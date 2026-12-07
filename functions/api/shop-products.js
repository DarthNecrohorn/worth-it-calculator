import { recordAdminApiUsage } from "../lib/admin-usage.js";

const RESPONSE_CACHE_SECONDS = 300;

function jsonResponse(data,status=200,cacheSeconds=0){
    const headers=new Headers({
        "Content-Type":"application/json; charset=UTF-8",
        "Access-Control-Allow-Origin":"*",
        "Access-Control-Allow-Methods":"GET, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type, Accept"
    });
    if(cacheSeconds>0){
        headers.set("Cache-Control",`public, max-age=60, s-maxage=${cacheSeconds}`);
        headers.set("Cloudflare-CDN-Cache-Control",`public, max-age=${cacheSeconds}`);
    }else headers.set("Cache-Control","no-store");
    return new Response(JSON.stringify(data),{status,headers});
}

function responseHeaders(sourceHeaders,{gzip=false,cacheSeconds=0}={}){
    const headers=new Headers(sourceHeaders);
    headers.set("Content-Type","application/json; charset=UTF-8");
    headers.set("Access-Control-Allow-Origin","*");
    headers.set("Access-Control-Allow-Methods","GET, OPTIONS");
    headers.set("Access-Control-Allow-Headers","Content-Type, Accept");
    headers.delete("Content-Length");
    headers.delete("ETag");
    headers.delete("Last-Modified");
    if(gzip){
        headers.set("Content-Encoding","gzip");
        headers.set("Vary","Accept-Encoding");
    }else headers.delete("Content-Encoding");
    if(cacheSeconds>0){
        headers.set("Cache-Control",`public, max-age=60, s-maxage=${cacheSeconds}`);
        headers.set("Cloudflare-CDN-Cache-Control",`public, max-age=${cacheSeconds}`);
    }else headers.set("Cache-Control","no-store");
    return headers;
}

async function getAsset(context,path){
    if(!context.env?.ASSETS)return null;
    const response=await context.env.ASSETS.fetch(new URL(path,context.request.url));
    return response.ok?response:null;
}

export async function onRequestGet(context){
    const requestUrl=new URL(context.request.url);
    const debugMode=requestUrl.searchParams.get("debug")==="1";
    /* Cache API is optional in some Pages runtimes; CDN headers remain the fallback. */
    const responseCache=typeof caches!=="undefined"?caches.default:null;
    const cacheKey=new Request("https://worth-it-internal-cache.local/shop-products/response-v2");

    if(!debugMode && responseCache){
        const cached=await responseCache.match(cacheKey);
        if(cached)return cached;
    }

    recordAdminApiUsage(context,{
        apiKey:"shop-affiliate-feed",
        provider:"Awin Standard Feeds — GitHub Actions"
    });

    const packedAsset=await getAsset(context,"/data/shop-products-awin.json.gz");
    if(packedAsset){
        if(debugMode){
            /*
             * Do not decompress the full 64 MB+ catalogue just to answer a
             * diagnostics request. The importer writes a compact sidecar
             * containing feed statuses and product counts.
             */
            const metadataAsset=await getAsset(context,"/data/shop-products-awin-meta.json");
            if(metadataAsset){
                const payload=await metadataAsset.json();
                const feeds=Array.isArray(payload?.feeds)?payload.feeds:[];
                return jsonResponse({
                    ...payload,
                    debug:{
                        source:"GitHub Actions repository secrets",
                        productCount:Number(payload?.totalProducts)||0,
                        feedCount:feeds.length,
                        loadedFeedCount:feeds.filter(feed=>feed?.status==="loaded").length,
                        metadataAvailable:true
                    }
                },200,RESPONSE_CACHE_SECONDS);
            }

            return jsonResponse({
                ok:true,
                configured:false,
                source:"github-standard-feed-import",
                generatedAt:null,
                feeds:[],
                debug:{
                    source:"Compressed Awin product snapshot",
                    productCount:null,
                    feedCount:0,
                    loadedFeedCount:0,
                    metadataAvailable:false
                }
            },200,RESPONSE_CACHE_SECONDS);
        }

        const response=new Response(packedAsset.body,{
            status:200,
            headers:responseHeaders(packedAsset.headers,{gzip:true,cacheSeconds:RESPONSE_CACHE_SECONDS})
        });
        if(responseCache){
            if(responseCache){
                try{await responseCache.put(cacheKey,response.clone());}catch{}
            }
        }
        return response;
    }

    /* Keep the old catalogue accessible until the first successful gzip import. */
    const legacyAsset=await getAsset(context,"/data/shop-products-awin.json");
    if(legacyAsset){
        const response=new Response(legacyAsset.body,{
            status:200,
            headers:responseHeaders(legacyAsset.headers,{cacheSeconds:RESPONSE_CACHE_SECONDS})
        });
        if(!debugMode){
            try{await responseCache.put(cacheKey,response.clone());}catch{}
        }
        return response;
    }

    return jsonResponse({
        ok:true,configured:false,source:"github-standard-feed-import",
        generatedAt:null,products:[],feeds:[]
    },200,RESPONSE_CACHE_SECONDS);
}

export async function onRequestOptions(){
    return new Response(null,{status:204,headers:{
        "Access-Control-Allow-Origin":"*",
        "Access-Control-Allow-Methods":"GET, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type, Accept"
    }});
}
