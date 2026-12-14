import { recordAdminApiUsage } from "../lib/admin-usage.js";

const RESPONSE_CACHE_SECONDS = 300;
const DEFAULT_PAGE_SIZE = 20;
const MOBILE_PAGE_SIZE = 10;
const INDEX_PATH = "/data/shop-products-awin-index.json.gz";
const META_PATH = "/data/shop-products-awin-meta.json";

/*
 * Cache the parsed compact index for the lifetime of each Worker isolate.
 * Browsers never receive this index: only the requested page of 10 or 20
 * product records leaves the API. The index contains card/filter fields only,
 * not the full Awin feed payload.
 */
let shopProductIndexPromise = null;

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
    }else{
        headers.set("Cache-Control","no-store");
    }

    return new Response(JSON.stringify(data),{status,headers});
}

async function getAsset(context,path){
    if(!context.env?.ASSETS)return null;

    const response=await context.env.ASSETS.fetch(
        new URL(path,context.request.url)
    );

    return response.ok?response:null;
}

async function getCatalogMetadata(context){
    const asset=await getAsset(context,META_PATH);
    if(!asset)return null;

    const metadata=await asset.json();
    return metadata && typeof metadata==="object"?metadata:null;
}

async function getShopProductIndex(context){
    if(!shopProductIndexPromise){
        shopProductIndexPromise=(async()=>{
            const asset=await getAsset(context,INDEX_PATH);
            if(!asset){
                throw new Error("The compact Shop product index has not been published yet.");
            }

            if(typeof DecompressionStream!=="function"){
                throw new Error("Gzip decompression is unavailable in this Pages runtime.");
            }

            const decoded=asset.body.pipeThrough(
                new DecompressionStream("gzip")
            );
            const payload=await new Response(decoded).json();

            if(
                !payload ||
                !Array.isArray(payload.products) ||
                !Number.isFinite(Number(payload.totalProducts))
            ){
                throw new Error("The compact Shop product index is invalid.");
            }

            return payload;
        })().catch(error=>{
            shopProductIndexPromise=null;
            throw error;
        });
    }

    return shopProductIndexPromise;
}

function normalizeSearch(value){
    return String(value||"")
        .trim()
        .toLocaleLowerCase("en")
        .slice(0,100);
}

function compareTitles(a,b){
    return String(a?.title||"").localeCompare(
        String(b?.title||""),
        "en",
        {sensitivity:"base"}
    );
}

function productMatchesFilters(product,filters){
    if(filters.partner!=="all"&&product.partnerId!==filters.partner){
        return false;
    }

    if(filters.category!=="all"&&product.category!==filters.category){
        return false;
    }

    if(filters.country!=="all"){
        const countries=Array.isArray(product?.availability?.countries)
            ?product.availability.countries
            :Array.isArray(product?.shippingCountries)
                ?product.shippingCountries
                :[];

        if(!countries.includes(filters.country))return false;
    }

    if(filters.query){
        const searchable=[
            product.title,
            product.store,
            product.partnerName,
            product.category
        ].filter(Boolean).join(" ").toLowerCase();

        if(!searchable.includes(filters.query))return false;
    }

    return true;
}

function pageResponse(index,metadata,filters){
    const source=Array.isArray(index.products)?index.products:[];
    const pageSize=filters.pageSize;
    const sortKey=filters.sort==="price"||filters.sort==="az"?filters.sort:"featured";
    const indexedOrder=
        sortKey==="price"
            ?index.sortOrders?.price
            :sortKey==="az"
                ?index.sortOrders?.az
                :null;
    const hasValidOrder=
        Array.isArray(indexedOrder) &&
        indexedOrder.length===source.length;
    const filterOrder=index.filterOrders?.[sortKey];
    const categoryOrder=filters.category!=="all"?filterOrder?.categories?.[filters.category]:null;
    const partnerOrder=filters.partner!=="all"?filterOrder?.partners?.[filters.partner]:null;
    const candidates=Array.isArray(categoryOrder)&&Array.isArray(partnerOrder)
        ?(categoryOrder.length<=partnerOrder.length?categoryOrder:partnerOrder)
        :Array.isArray(categoryOrder)?categoryOrder
            :Array.isArray(partnerOrder)?partnerOrder
                :null;
    const scanLength=candidates?candidates.length:hasValidOrder?indexedOrder.length:source.length;
    const requestedStart=(filters.page-1)*pageSize;
    let totalCount=0;
    let selected=[];
    const productAt=cursor=>source[candidates?candidates[cursor]:hasValidOrder?indexedOrder[cursor]:cursor];
    const copyPublicProduct=product=>{
        const availability=product.availability&&typeof product.availability==="object"?product.availability:{};
        const {searchText,...publicProduct}=product;
        return {
            ...publicProduct,
            shippingCountries:Array.isArray(availability.countries)?availability.countries:product.shippingCountries||[],
            shippingCoverageType:availability.coverageType||product.shippingCoverageType||"unknown",
            shippingCoverageLabel:availability.coverageLabel||product.shippingCoverageLabel||"",
            shippingSourceLabel:availability.sourceLabel||product.shippingSourceLabel||"",
            shippingSourceUrl:availability.sourceUrl||product.shippingSourceUrl||"",
            shippingVerifiedAt:availability.verifiedAt||product.shippingVerifiedAt||"",
            shippingNote:availability.note||product.shippingNote||""
        };
    };

    if(filters.partner==="all"&&filters.category==="all"&&filters.country==="all"&&!filters.query){
        totalCount=Number(index.totalProducts)||Number(metadata.totalProducts)||source.length;
        const totalPages=Math.max(1,Math.ceil(totalCount/pageSize));
        const page=Math.min(filters.page,totalPages);
        const start=(page-1)*pageSize;
        selected=[];
        for(let cursor=start;cursor<Math.min(start+pageSize,scanLength);cursor++){
            const product=productAt(cursor);
            if(product)selected.push(copyPublicProduct(product));
        }
        return {
            ok:true,configured:true,source:"github-standard-feed-import",
            version:index.version||metadata.version||null,
            generatedAt:index.generatedAt||metadata.generatedAt||null,
            totalProducts:Number(metadata.totalProducts)||source.length,totalCount,page,pageSize,totalPages,
            filters:{partner:filters.partner,category:filters.category,country:filters.country,query:filters.query,sort:filters.sort,pageSize},
            facets:{loadedPartnerCount:Number(metadata.loadedPartnerCount)||0,uniqueDestinationCount:Number(metadata.uniqueDestinationCount)||0,categoryCounts:metadata.categoryCounts||{},partnerCounts:metadata.partnerCounts||{},countryCodes:Array.isArray(metadata.countryCodes)?metadata.countryCodes:[],partnerSummaries:metadata.partnerSummaries||{}},
            products:selected,
            pageRange:{first:totalCount?start+1:0,last:totalCount?Math.min(totalCount,start+selected.length):0}
        };
    }

    for(let cursor=0;cursor<scanLength;cursor++){
        const product=productAt(cursor);

        if(!product||!productMatchesFilters(product,filters))continue;

        if(totalCount>=requestedStart&&totalCount<requestedStart+pageSize){
            selected.push(copyPublicProduct(product));
        }

        totalCount++;
    }

    const totalPages=Math.max(1,Math.ceil(totalCount/pageSize));
    const page=Math.min(filters.page,totalPages);

    /* A direct out-of-range API request returns the final valid page. */
    if(page!==filters.page){
        const finalStart=(page-1)*pageSize;
        selected=[];
        let matched=0;

        for(let cursor=0;cursor<scanLength&&selected.length<pageSize;cursor++){
            const product=productAt(cursor);

            if(!product||!productMatchesFilters(product,filters))continue;

            if(matched>=finalStart){
                selected.push(copyPublicProduct(product));
            }
            matched++;
        }
    }

    const start=(page-1)*pageSize;

    return {
        ok:true,
        configured:true,
        source:"github-standard-feed-import",
        version:index.version||metadata.version||null,
        generatedAt:index.generatedAt||metadata.generatedAt||null,
        totalProducts:Number(metadata.totalProducts)||source.length,
        totalCount,
        page,
        pageSize,
        totalPages,
        filters:{
            partner:filters.partner,
            category:filters.category,
            country:filters.country,
            query:filters.query,
            sort:filters.sort,
            pageSize
        },
        facets:{
            loadedPartnerCount:Number(metadata.loadedPartnerCount)||0,
            uniqueDestinationCount:Number(metadata.uniqueDestinationCount)||0,
            categoryCounts:metadata.categoryCounts||{},
            partnerCounts:metadata.partnerCounts||{},
            countryCodes:Array.isArray(metadata.countryCodes)?metadata.countryCodes:[],
            partnerSummaries:metadata.partnerSummaries||{}
        },
        products:selected,
        pageRange:{
            first:totalCount?start+1:0,
            last:totalCount?Math.min(totalCount,start+selected.length):0
        }
    };
}

function getRequestedPageSize(url){
    const requested=Number(url.searchParams.get("pageSize"));
    return requested===MOBILE_PAGE_SIZE?MOBILE_PAGE_SIZE:DEFAULT_PAGE_SIZE;
}

function getFilters(url){
    const rawPage=Number(url.searchParams.get("page")||1);
    const sort=url.searchParams.get("sort")||"featured";
    const partner=url.searchParams.get("partner")||"all";
    const category=url.searchParams.get("category")||"all";
    const country=(url.searchParams.get("country")||"all").toUpperCase();

    return {
        page:Number.isSafeInteger(rawPage)&&rawPage>0?rawPage:1,
        pageSize:getRequestedPageSize(url),
        sort:["featured","discount","price","az"].includes(sort)?sort:"featured",
        partner:partner==="all"? "all":partner.slice(0,80),
        category:category==="all"?"all":category.slice(0,80),
        country:country==="ALL"?"all":/^[A-Z]{2}$/.test(country)?country:"all",
        query:normalizeSearch(url.searchParams.get("q"))
    };
}


export async function onRequestGet(context){
    const requestUrl=new URL(context.request.url);
    const debugMode=requestUrl.searchParams.get("debug")==="1";
    const metadataMode=requestUrl.searchParams.get("meta")==="1";

    const responseCache=typeof caches!=="undefined"?caches.default:null;
    const cacheKey=new Request(requestUrl.toString(),{method:"GET"});

    if(!debugMode&&!metadataMode&&responseCache){
        const cached=await responseCache.match(cacheKey);
        if(cached)return cached;
    }

    recordAdminApiUsage(context,{
        apiKey:"shop-affiliate-feed",
        provider:"Awin Standard Feeds — GitHub Actions"
    });

    try{
        const metadata=await getCatalogMetadata(context);

        if(metadataMode){
            if(!metadata){
                return jsonResponse({
                    ok:false,
                    configured:false,
                    error:"shop_metadata_unavailable"
                },503);
            }

            return jsonResponse(metadata,200,RESPONSE_CACHE_SECONDS);
        }

        if(debugMode){
            if(!metadata){
                return jsonResponse({
                    ok:false,
                    configured:false,
                    debug:{
                        metadataAvailable:false,
                        indexAvailable:false
                    }
                },503);
            }

            return jsonResponse({
                ...metadata,
                debug:{
                    source:"Compact server-side Shop index",
                    productCount:Number(metadata.totalProducts)||0,
                    feedCount:Array.isArray(metadata.feeds)?metadata.feeds.length:0,
                    loadedFeedCount:Array.isArray(metadata.feeds)
                        ?metadata.feeds.filter(feed=>feed?.status==="loaded").length
                        :0,
                    indexPath:INDEX_PATH,
                    metadataAvailable:true
                }
            },200,RESPONSE_CACHE_SECONDS);
        }

        const index=await getShopProductIndex(context);
        if(!metadata){
            return jsonResponse({
                ok:false,
                configured:false,
                error:"shop_metadata_unavailable"
            },503);
        }

        const filters=getFilters(requestUrl);
        const payload=pageResponse(index,metadata,filters);
        const response=jsonResponse(payload,200,RESPONSE_CACHE_SECONDS);

        if(responseCache){
            try{await responseCache.put(cacheKey,response.clone());}catch{}
        }

        return response;
    }catch(error){
        console.error("Shop product page request failed:",error);
        return jsonResponse({
            ok:false,
            configured:false,
            error:"shop_catalog_unavailable",
            message:"The Shop catalogue is temporarily unavailable. Please try again."
        },503);
    }
}

export async function onRequestOptions(){
    return new Response(null,{status:204,headers:{
        "Access-Control-Allow-Origin":"*",
        "Access-Control-Allow-Methods":"GET, OPTIONS",
        "Access-Control-Allow-Headers":"Content-Type, Accept"
    }});
}
