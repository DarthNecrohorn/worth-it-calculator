/* =========================================================
   NEWS QUALITY + TITLE CLEANUP
========================================================= */

function isLowQualityNewsArticle(article) {
    const title = String(article?.title || "").trim();
    const description = String(article?.description || "").trim();
    const text = `${title} ${description}`.toLowerCase();

    if (!title) return true;

    const junkTitlePatterns = [
        /^environmental-management-[a-z0-9-]+$/i,
        /^french-irish-[a-z0-9-]+$/i,
        /^english-[a-z-]+-[a-z0-9]+$/i,
        /^politics-philosophy-economics-[a-z0-9-]+$/i,
        /^accounting-major-[a-z0-9-]+$/i,
        /^social-policy-sociology-[a-z0-9-]+$/i,
        /^law-senior-status-[a-z0-9-]+$/i,
        /^international-business-major-[a-z0-9-]+$/i,
        /^daily buzz:/i,
        /^commission some research$/i,
        /^pacnews one,/i
    ];

    if (junkTitlePatterns.some(pattern => pattern.test(title))) {
        return true;
    }

    if (/\bshort interest\b/i.test(text)) return true;
    if (/\binsider selling\b/i.test(text)) return true;
    if (/\bpatch \d+(?:\.\d+)* .*ptr\b/i.test(title)) return true;
    if (/\bat no reserve\b/i.test(title)) return true;
    if (/\bno reserve\b/i.test(title) && /\b\d{4}\b/.test(title)) return true;

    return false;
}

function cleanNewsTitle(title) {
    let value = String(title || "")
        .replace(/\s+/g, " ")
        .trim();

    if (!value) return "Untitled story";

    const letters = value.replace(/[^A-Za-z]/g, "");
    if (
        letters.length >= 12 &&
        letters === letters.toUpperCase() &&
        letters !== letters.toLowerCase()
    ) {
        value = value
            .toLowerCase()
            .replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix, letter) =>
                prefix + letter.toUpperCase()
            );
    }

    const MAX_LENGTH = 120;

    if (value.length <= MAX_LENGTH) {
        return value;
    }

    const shortened = value.slice(0, MAX_LENGTH);

    const punctuationCut = Math.max(
        shortened.lastIndexOf(". "),
        shortened.lastIndexOf(" — "),
        shortened.lastIndexOf(" – "),
        shortened.lastIndexOf(": "),
        shortened.lastIndexOf(" - ")
    );

    if (punctuationCut >= 55) {
        return shortened.slice(0, punctuationCut).trim();
    }

    const wordCut = shortened.lastIndexOf(" ");
    return (wordCut >= 70 ? shortened.slice(0, wordCut) : shortened).trim() + "…";
}

/* =========================================================
   NEWS CATEGORY RENDER
========================================================= */

function renderNewsCategory(
    container,
    articles,
    limit = null,
    categoryName = ""
) {

    if (!container) return;


    if (!Array.isArray(articles) || !articles.length) {

        container.innerHTML = `
            <div class="news-loading">
                No stories available.
            </div>
        `;

        return;
    }


    /*
     * All News = no limit.
     * Individual categories = maximum 12.
     */

    const visibleArticles =
        limit === null
            ? articles
            : articles.slice(0, limit);


    const category =
        container.closest(".news-category");


    if (category) {

        const count =
            category.querySelector(
                ".news-category-header span"
            );


        if (count) {

            count.textContent =
                `${visibleArticles.length} stories`;

        }

    }


    container.innerHTML = "";


    visibleArticles.forEach(article => {

        if (article && !article.newsCategory) {
            article.newsCategory =
                String(
                    categoryName || ""
                ).trim().toLowerCase();
        }

        const card =
            document.createElement("article");


        card.className =
            "news-card";


        const articleUrl =
            String(
                article?.url || ""
            ).trim();


        card.dataset.newsUrl =
            articleUrl;

        card.dataset.newsCategory =
            String(
                article?.newsCategory ||
                ""
            ).trim().toLowerCase();

        const imageDecision =
            article?.newsImage &&
            typeof article.newsImage === "object"
                ? article.newsImage
                : null;

        const image =
            imageDecision?.status === "allowed" &&
            isUsableDirectNewsImage(
                imageDecision.image
            )
                ? 
                    '<div class="news-card-image-loaded">' +
                        '<img class="news-card-image-inner" src="' +
                            escapeNewsHtml(
                                imageDecision.image
                            ) +
                            '" alt="' +
                            escapeNewsHtml(
                                imageDecision.alt ||
                                article.title ||
                                "News image"
                            ) +
                            '" loading="lazy" decoding="async" fetchpriority="high" referrerpolicy="no-referrer">' +
                        '<span class="news-card-image-credit" title="' +
                            escapeNewsHtml(
                                [
                                    imageDecision.license,
                                    imageDecision.credit
                                ]
                                    .filter(Boolean)
                                    .join(" · ") ||
                                "Commercially permitted source image"
                            ) +
                            '">Source · ' +
                            escapeNewsHtml(
                                [
                                    imageDecision.license,
                                    imageDecision.credit
                                ]
                                    .filter(Boolean)
                                    .join(" · ") ||
                                "Commercially permitted"
                            ) +
                        '</span>' +
                    '</div>'
                : newsImagePlaceholderHtml(
                    imageDecision,
                    card.dataset.newsCategory
                );


        const source =
            article.source ||
            "Unknown source";


        const title =
            cleanNewsTitle(article.title);


        const description =
            article.description ||
            "";


        const time =
            article.publishedAt
                ? formatNewsTime(article.publishedAt)
                : "";

        const timeLabel =
            article.dateLabel
                ? `${article.dateLabel}: ${time}`
                : time;


        card.innerHTML = `

            <a
                href="${escapeNewsHtml(article.url || "#")}"
                target="_blank"
                rel="noopener noreferrer"
            >

                ${image}

                <div class="news-card-source">
                    ${escapeNewsHtml(source)}
                </div>

                <div class="news-card-title">
                    ${escapeNewsHtml(title)}
                </div>

                ${description
                    ? `<div class="news-card-description">${escapeNewsHtml(description)}</div>`
                    : ""}

                <div class="news-card-time">
                    ${escapeNewsHtml(timeLabel)}
                </div>

            </a>

            ${article.storyUrl
                ? `<div class="news-card-attribution"><a href="${escapeNewsHtml(article.storyUrl)}" target="_blank" rel="noopener noreferrer">Coverage via CheckNews</a></div>`
                : ""}

        `;

        container.appendChild(card);

        bindNewsImageError(
            card,
            article
        );

    });

}


/* =========================================================
   NEWS IMAGE RESOLVER
========================================================= */

const NEWS_IMAGE_BATCH_ENDPOINT =
    "/api/news-images";

const NEWS_IMAGE_BATCH_SIZE =
    12;

const NEWS_IMAGE_REQUEST_CONCURRENCY =
    4;

const newsImageRequestsInFlight =
    new Set();

const newsImageUsedUrls =
    new Set();

const newsImageReservedKeys =
    new Set();

function isUsableDirectNewsImage(
    value
) {
    return /^https:\/\//i.test(
        String(value || "").trim()
    );
}

function getNewsImageUsageKey(
    imageUrl
) {
    return String(
        imageUrl || ""
    )
        .trim()
        .toLowerCase();
}

function resetNewsImageUsage() {
    newsImageUsedUrls.clear();
    newsImageReservedKeys.clear();

    Object.values(
        newsData || {}
    ).forEach(
        categoryArticles => {

            if (!Array.isArray(categoryArticles)) {
                return;
            }

            categoryArticles.forEach(
                article => {

                    const image =
                        article?.newsImage;

                    if (
                        image?.status === "allowed" &&
                        isUsableDirectNewsImage(
                            image.image
                        )
                    ) {

                        newsImageUsedUrls.add(
                            image.image
                        );

                        newsImageReservedKeys.add(
                            getNewsImageUsageKey(
                                image.image
                            )
                        );

                    }

                }
            );

        }
    );
}

function getNewsFallbackReason(
    decision
) {
    const reason =
        String(
            decision?.reason || ""
        ).trim();

    if (
        /commercial-use copyright permission/i.test(
            reason
        )
    ) {
        return "Publisher image license could not be verified.";
    }

    if (
        /no public lead image/i.test(
            reason
        )
    ) {
        return "No public lead image was found.";
    }

    if (
        /source website could not be checked/i.test(
            reason
        )
    ) {
        return "Publisher page could not be checked.";
    }

    if (
        /took too long to respond/i.test(
            reason
        )
    ) {
        return "Publisher page took too long to respond.";
    }

    if (
        /non-commercial/i.test(
            reason
        )
    ) {
        return "The source image is marked non-commercial.";
    }

    if (
        /could not be loaded/i.test(
            reason
        )
    ) {
        return "The licensed source image could not be loaded.";
    }

    return (
        reason ||
        "Source image cannot be safely reused."
    );
}

function newsImagePlaceholderHtml(
    decision,
    categoryName = ""
) {
    const status =
        String(
            decision?.status ||
            "pending"
        );

    const category =
        String(
            categoryName ||
            "world"
        )
            .trim()
            .toLowerCase();

    const reason =
        getNewsFallbackReason(
            decision
        );

    return (
        '<div class="news-card-image news-card-placeholder news-image-status news-card-fallback-visual news-fallback-category-' +
        escapeNewsHtml(category) +
        '"' +
        ' data-news-image-state="' +
        escapeNewsHtml(status) +
        '"' +
        ' data-news-fallback-category="' +
        escapeNewsHtml(category) +
        '">' +
        '<div class="news-fallback-art" aria-hidden="true">' +
            '<div class="news-fallback-orbit news-fallback-orbit-one"></div>' +
            '<div class="news-fallback-orbit news-fallback-orbit-two"></div>' +
            '<div class="news-fallback-icon">' +
                escapeNewsHtml(
                    NEWS_CATEGORY_LABELS?.[category]
                        ?.split(" ")[0] ||
                    "📰"
                ) +
            '</div>' +
            '<div class="news-fallback-accent"></div>' +
        '</div>' +
        '<div class="news-fallback-caption">' +
            '<strong>Automatic fallback visual</strong>' +
            '<span>Not the article image</span>' +
            '<small>' +
                escapeNewsHtml(reason) +
            '</small>' +
        '</div>' +
        '</div>'
    );
}

function bindNewsImageError(
    card,
    article
) {
    const image =
        card?.querySelector(
            ".news-card-image-inner"
        );

    if (!image) {
        return;
    }

    image.addEventListener(
        "error",
        () => {

            const decision = {
                status:
                    "unavailable",
                image: "",
                reason:
                    "The licensed source image could not be loaded from the publisher website."
            };

            if (article) {
                article.newsImage =
                    decision;
            }

            const imageBox =
                card.querySelector(
                    ".news-card-image-loaded"
                );

            if (imageBox) {
                imageBox.outerHTML =
                    newsImagePlaceholderHtml(
                        decision
                    );
            }

            writeNewsFeedSnapshot(
                newsFeedAccountScope,
                newsData?.__meta?.generatedAt
            );

        },
        {
            once: true
        }
    );
}


function applyNewsImageDecisionToCard(
    card,
    article,
    decision
) {
    if (!card) {
        return;
    }

    const imageBox =
        card.querySelector(
            '[data-news-image-state]'
        );

    if (!imageBox) {
        return;
    }

    const image =
        String(
            decision?.image || ""
        ).trim();

    if (
        decision?.status === "allowed" &&
        isUsableDirectNewsImage(image)
    ) {

        const imageKey =
            getNewsImageUsageKey(
                image
            );

        if (
            newsImageReservedKeys.has(
                imageKey
            )
        ) {

            const duplicateDecision = {
                status:
                    "blocked",
                image: "",
                reason:
                    "The same source image is already used by another News card in this update."
            };

            article.newsImage =
                duplicateDecision;

            imageBox.outerHTML =
                newsImagePlaceholderHtml(
                    duplicateDecision
                );


        bindNewsImageError(
            card,
            article
        );

            return;

        }

        newsImageUsedUrls.add(
            image
        );

        newsImageReservedKeys.add(
            imageKey
        );

        article.newsImage = {
            ...decision,
            image
        };

        imageBox.outerHTML =
            '<div class="news-card-image-loaded">' +
                '<img ' +
                    'class="news-card-image-inner" ' +
                    'src="' +
                        escapeNewsHtml(image) +
                    '" ' +
                    'alt="' +
                        escapeNewsHtml(
                            article?.title ||
                            "News image"
                        ) +
                    '" ' +
                    'loading="lazy" ' +
                    'decoding="async" ' +
                    'referrerpolicy="no-referrer"' +
                '>' +
                '<span ' +
                    'class="news-card-image-credit" ' +
                    'title="' +
                        escapeNewsHtml(
                            decision?.license ||
                            "Commercially permitted source image"
                        ) +
                    '"' +
                '>' +
                    'Source · ' +
                    escapeNewsHtml(
                        decision?.license ||
                        "Commercially permitted"
                    ) +
                '</span>' +
            '</div>';

        return;
    }

    article.newsImage = {
        ...decision
    };

    imageBox.outerHTML =
        newsImagePlaceholderHtml(
            decision,
            card?.dataset?.newsCategory || ""
        );
}

async function requestNewsSourceImages(
    articles
) {
    const urls =
        [
            ...new Set(
                (
                    Array.isArray(articles)
                        ? articles
                        : []
                )
                    .map(
                        article =>
                            String(
                                article?.url || ""
                            ).trim()
                    )
                    .filter(Boolean)
            )
        ].slice(
            0,
            NEWS_IMAGE_BATCH_SIZE
        );

    const pendingUrls =
        urls.filter(
            url =>
                !newsImageRequestsInFlight.has(
                    url.toLowerCase()
                )
        );

    if (!pendingUrls.length) {
        return;
    }

    pendingUrls.forEach(
        url =>
            newsImageRequestsInFlight.add(
                url.toLowerCase()
            )
    );

    try {

        const response =
            await fetch(
                NEWS_IMAGE_BATCH_ENDPOINT,
                {
                    method: "POST",
                    headers: {
                        "Content-Type":
                            "application/json",
                        "Accept":
                            "application/json"
                    },
                    body:
                        JSON.stringify({
                            articles:
                                pendingUrls.map(
                                    url => ({
                                        url
                                    })
                                )
                        })
                }
            );

        if (!response.ok) {
            throw new Error(
                "News image resolver error: " +
                response.status
            );
        }

        const payload =
            await response.json();

        const results =
            payload?.results || {};

        const cards =
            new Map();

        document
            .querySelectorAll(
                ".news-card[data-news-url]"
            )
            .forEach(
                card => {

                    const url =
                        String(
                            card.dataset.newsUrl ||
                            ""
                        )
                            .trim()
                            .toLowerCase();

                    if (url) {
                        cards.set(
                            url,
                            card
                        );
                    }

                }
            );

        const articleMap =
            new Map();

        Object.values(
            newsData || {}
        ).forEach(
            categoryArticles => {

                if (!Array.isArray(categoryArticles)) {
                    return;
                }

                categoryArticles.forEach(
                    article => {

                        const url =
                            String(
                                article?.url || ""
                            )
                                .trim()
                                .toLowerCase();

                        if (url) {
                            articleMap.set(
                                url,
                                article
                            );
                        }

                    }
                );

            }
        );

        Object.entries(
            results
        ).forEach(
            ([url, decision]) => {

                const key =
                    String(url)
                        .trim()
                        .toLowerCase();

                const article =
                    articleMap.get(
                        key
                    );

                if (!article) {
                    return;
                }

                applyNewsImageDecisionToCard(
                    cards.get(key),
                    article,
                    decision
                );

            }
        );

        writeNewsFeedSnapshot(
            newsFeedAccountScope,
            newsData?.__meta?.generatedAt
        );

    } catch (error) {

        console.debug(
            "News source image batch skipped:",
            error
        );

    } finally {

        pendingUrls.forEach(
            url =>
                newsImageRequestsInFlight.delete(
                    url.toLowerCase()
                )
        );

    }
}

function hydrateNewsImages(
    articles
) {
    if (
        !Array.isArray(articles) ||
        !articles.length
    ) {
        return;
    }

    const cards =
        [
            ...document.querySelectorAll(
                ".news-card[data-news-url]"
            )
        ];

    const byUrl =
        new Map(
            articles.map(
                article => [
                    String(
                        article?.url || ""
                    )
                        .trim()
                        .toLowerCase(),
                    article
                ]
            )
        );

    const initialCards =
        cards.slice(
            0,
            NEWS_IMAGE_BATCH_SIZE
        );

    const initialArticles =
        initialCards
            .map(
                card =>
                    byUrl.get(
                        String(
                            card.dataset.newsUrl ||
                            ""
                        )
                            .trim()
                            .toLowerCase()
                    )
            )
            .filter(
                article =>
                    article &&
                    !article.newsImage
            );

    if (initialArticles.length) {
        void requestNewsSourceImages(
            initialArticles
        );
    }

    if (
        cards.length <= NEWS_IMAGE_BATCH_SIZE ||
        !("IntersectionObserver" in window)
    ) {
        return;
    }

    const observer =
        new IntersectionObserver(
            entries => {

                const visibleArticles = [];

                entries.forEach(
                    entry => {

                        if (
                            !entry.isIntersecting
                        ) {
                            return;
                        }

                        observer.unobserve(
                            entry.target
                        );

                        const article =
                            byUrl.get(
                                String(
                                    entry.target.dataset.newsUrl ||
                                    ""
                                )
                                    .trim()
                                    .toLowerCase()
                            );

                        if (
                            article &&
                            !article.newsImage
                        ) {
                            visibleArticles.push(
                                article
                            );
                        }

                    }
                );

                if (visibleArticles.length) {
                    void requestNewsSourceImages(
                        visibleArticles
                    );
                }

            },
            {
                rootMargin:
                    "1200px 0px"
            }
        );

    cards.slice(
        NEWS_IMAGE_BATCH_SIZE
    ).forEach(
        card =>
            observer.observe(
                card
            )
    );
}


/* =========================================================
   NEWS HTML ESCAPE
========================================================= */


/* =========================================================
   NEWS HTML ESCAPE
========================================================= */

function escapeNewsHtml(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}


/* =========================================================
   NEWS TIME FORMAT
========================================================= */

function formatNewsTime(date) {

    const time =
        new Date(date);


    if (Number.isNaN(time.getTime())) {
        return "";
    }


    return time.toLocaleString(
        "en-US",
        {
            dateStyle: "medium",
            timeStyle: "short"
        }
    );

}


/* =========================================================
   NEWS DATA
========================================================= */

let newsData = {};

/*
 * Avoid refetching the same news payload every time visitors switch
 * away from and back to News. The snapshot remains available locally;
 * a fresh API check is allowed at most once per five minutes per tab.
 */
let newsLoadInProgress = false;
let newsLastSuccessfulLoadAt = 0;
const NEWS_MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const NEWS_MAX_AGE_MS = 96 * 60 * 60 * 1000;
const NEWS_UNDERFILLED_CATEGORY_RETENTION_MS = 48 * 60 * 60 * 1000;
const NEWS_MAX_CATEGORY_ARTICLES = 12;
const NEWS_MAX_FUTURE_SKEW_MS = 6 * 60 * 60 * 1000;

function newsPublishedAtTimestamp(article) {
    const raw =
        article?.publishedAt ||
        article?.pubDate ||
        article?.date ||
        "";
    const timestamp = Date.parse(String(raw).trim());
    return Number.isFinite(timestamp) ? timestamp : null;
}

function isRecentNewsArticle(article, now = Date.now()) {
    const timestamp = newsPublishedAtTimestamp(article);
    if (timestamp === null) return false;

    const age = now - timestamp;
    return age <= NEWS_MAX_AGE_MS &&
        age >= -NEWS_MAX_FUTURE_SKEW_MS;
}

function isWithinUnderfilledNewsRetention(article, now = Date.now()) {
    const timestamp = newsPublishedAtTimestamp(article);
    if (timestamp === null) return false;

    const age = now - timestamp;
    return age <= NEWS_UNDERFILLED_CATEGORY_RETENTION_MS &&
        age >= -NEWS_MAX_FUTURE_SKEW_MS;
}

function filterRecentNewsArticles(articles, now = Date.now()) {
    return (Array.isArray(articles) ? articles : [])
        .filter(article => isRecentNewsArticle(article, now));
}

function filterUnderfilledNewsArticles(articles, now = Date.now()) {
    return (Array.isArray(articles) ? articles : [])
        .filter(article => isWithinUnderfilledNewsRetention(article, now));
}

function filterRecentNewsData(data, now = Date.now()) {
    const filtered = { ...(data || {}) };

    Object.entries(filtered).forEach(([category, articles]) => {
        if (!Array.isArray(articles) || category === "all") {
            return;
        }

        const recentArticles = removeNewsDuplicates(
            filterRecentNewsArticles(articles, now)
        );
        const hasFullCategory = recentArticles.length >= NEWS_MAX_CATEGORY_ARTICLES;
        const retainedArticles = hasFullCategory
            ? recentArticles
            : removeNewsDuplicates(
                filterUnderfilledNewsArticles(articles, now)
            );

        filtered[category] = retainedArticles.slice(
            0,
            NEWS_MAX_CATEGORY_ARTICLES
        );
    });

    return filtered;
}

const NEWS_FEED_CACHE_PREFIX =
    "worth-it-news-feed-v9:";

const NEWS_IMAGE_POLICY_VERSION =
    "v3";

let newsFeedAccountScope =
    "guest";

function getNewsFeedStorageKey(
    scope
) {
    return NEWS_FEED_CACHE_PREFIX +
        String(
            scope || "guest"
        );
}

async function getNewsAccountScope() {
    try {
        /*
         * Reuse the main app's resolved session instead of making a separate
         * getUser() request when News opens. That extra request can trigger
         * token revalidation and is not needed just to choose a cache key.
         */
        if (
            window.worthItAuthStateResolved !== true &&
            window.worthItAuthReady &&
            typeof window.worthItAuthReady.then === "function"
        ) {
            await Promise.resolve(window.worthItAuthReady);
        }

        const id =
            window.worthItCurrentAuthUser?.id || "";

        return id
            ? "user:" + id
            : "guest";

    } catch (error) {
        console.debug(
            "News account scope unavailable:",
            error
        );

        const id =
            window.worthItCurrentAuthUser?.id || "";

        return id
            ? "user:" + id
            : "guest";
    }
}

function readNewsFeedSnapshot(
    scope
) {
    try {
        const raw =
            localStorage.getItem(
                getNewsFeedStorageKey(
                    scope
                )
            );

        if (!raw) {
            return null;
        }

        const parsed =
            JSON.parse(raw);

        if (
            !parsed ||
            typeof parsed !== "object" ||
            !parsed.data ||
            typeof parsed.data !== "object"
        ) {
            return null;
        }

        parsed.data = filterRecentNewsData(parsed.data);

        const hasRecentStories = Object.values(parsed.data)
            .some(categoryArticles =>
                Array.isArray(categoryArticles) && categoryArticles.length > 0
            );

        if (!hasRecentStories) {
            localStorage.removeItem(
                getNewsFeedStorageKey(scope)
            );
            return null;
        }

        if (
            parsed.imagePolicyVersion !==
            NEWS_IMAGE_POLICY_VERSION
        ) {
            /*
             * Keep the News cards themselves locked, but re-evaluate
             * image permissions once after an image-policy update.
             */
            Object.values(
                parsed.data || {}
            ).forEach(
                categoryArticles => {
                    if (!Array.isArray(categoryArticles)) {
                        return;
                    }

                    categoryArticles.forEach(
                        article => {
                            delete article.newsImage;
                        }
                    );
                }
            );

            parsed.imagePolicyVersion =
                NEWS_IMAGE_POLICY_VERSION;
        }

        return parsed;

    } catch (error) {
        console.debug(
            "News snapshot read skipped:",
            error
        );
        return null;
    }
}

function writeNewsFeedSnapshot(
    scope,
    generatedAt
) {
    try {
        localStorage.setItem(
            getNewsFeedStorageKey(
                scope
            ),
            JSON.stringify({
                generatedAt:
                    generatedAt ||
                    new Date().toISOString(),
                savedAt:
                    Date.now(),
                imagePolicyVersion:
                    NEWS_IMAGE_POLICY_VERSION,
                data:
                    filterRecentNewsData(newsData)
            })
        );
    } catch (error) {
        console.debug(
            "News snapshot write skipped:",
            error
        );
    }
}

function seedNewsImageUsageFromSnapshot() {
    newsImageUsedUrls.clear();
    newsImageReservedKeys.clear();

    Object.values(
        newsData || {}
    ).forEach(
        categoryArticles => {

            if (!Array.isArray(categoryArticles)) {
                return;
            }

            categoryArticles.forEach(
                article => {
                    const image =
                        article?.newsImage;

                    if (
                        image?.status === "allowed" &&
                        isUsableDirectNewsImage(
                            image.image
                        )
                    ) {
                        const key =
                            getNewsImageUsageKey(
                                image.image
                            );

                        newsImageUsedUrls.add(
                            image.image
                        );
                        newsImageReservedKeys.add(
                            key
                        );
                    }
                }
            );
        }
    );
}


/*
 * Prevent duplicate category event listeners
 * when News is opened multiple times.
 */

let newsCategoryButtonsInitialized =
    false;


/* =========================================================
   NEWS CATEGORY LABELS
========================================================= */

const NEWS_CATEGORY_LABELS = {

    all:
        "📰 All News",

    world:
        "🌍 World",

    technology:
        "💻 Technology",

    business:
        "💼 Business",

    science:
        "🔬 Science",

    weird:
        "🤯 Weird",

    awesome:
        "✨ Awesome",

    underrated:
        "💎 Underrated",

    sports:
        "🏆 Sports",

    gaming:
        "🎮 Gaming",

    crime:
        "🕵️ Crime",

    entertainment:
        "🎬 Entertainment",

    culture:
        "🎨 Culture",

    health:
        "❤️ Health",

    environment:
        "🌱 Environment",

    food:
        "🍽️ Food",

    education:
        "🎓 Education"

};


/* =========================================================
   REMOVE DUPLICATE NEWS
========================================================= */

function canonicalNewsUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";

    try {
        const parsed = new URL(raw);
        if (!/^https?:$/i.test(parsed.protocol)) {
            return raw.toLowerCase().split("#")[0];
        }

        const hostname = parsed.hostname
            .toLowerCase()
            .replace(/^www\./, "");
        const port = parsed.port && !["80", "443"].includes(parsed.port)
            ? ":" + parsed.port
            : "";
        const pathname = (parsed.pathname || "/")
            .replace(/\/{2,}/g, "/")
            .replace(/\/+$/, "") || "/";
        const trackingParameter = /^(?:utm_[a-z0-9_]+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|mkt_tok|_hsenc|_hsmi|vero_id|oly_anon_id|oly_enc_id|s_cid|yclid)$/i;

        for (const key of Array.from(parsed.searchParams.keys())) {
            if (trackingParameter.test(key)) {
                parsed.searchParams.delete(key);
            }
        }

        parsed.searchParams.sort();

        return hostname + port + pathname + parsed.search;
    } catch {
        return raw.toLowerCase().split("#")[0];
    }
}

function normalizeNewsTitleKey(value) {
    return String(value || "")
        .replace(/&amp;/gi, " and ")
        .replace(/&#39;|&apos;/gi, " ")
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .replace(/\s+/g, " ");
}

function newsTitleTokens(value) {
    const commonHeadlineWords = new Set([
        "a", "an", "and", "are", "as", "at", "be", "been", "before",
        "but", "by", "for", "from", "had", "has", "have", "how", "in",
        "into", "is", "it", "its", "of", "on", "or", "our", "said",
        "says", "the", "their", "this", "to", "was", "were", "what",
        "when", "where", "which", "who", "why", "with", " after ",
        "will", "would", "could", "should", "live", "latest", "update",
        "updates", "after"
    ]);
    return normalizeNewsTitleKey(value)
        .split(" ")
        .filter(token => token.length > 1 && !commonHeadlineWords.has(token));
}

function areNewsTitlesNearDuplicates(firstTitle, secondTitle) {
    const firstTokens = newsTitleTokens(firstTitle);
    const secondTokens = newsTitleTokens(secondTitle);

    if (firstTokens.length < 6 || secondTokens.length < 6) {
        return false;
    }

    const firstSet = new Set(firstTokens);
    const secondSet = new Set(secondTokens);
    let shared = 0;

    firstSet.forEach(token => {
        if (secondSet.has(token)) shared += 1;
    });

    const smallestSet = Math.min(firstSet.size, secondSet.size);
    const diceSimilarity =
        (2 * shared) / (firstSet.size + secondSet.size);

    return shared >= Math.max(5, Math.ceil(smallestSet * 0.8)) &&
        diceSimilarity >= 0.82;
}

function isNearDuplicateNewsArticle(article, retainedArticles) {
    const title = String(article?.title || "").trim();
    if (newsTitleTokens(title).length < 6) return false;

    const publishedAt = Date.parse(String(article?.publishedAt || ""));
    if (!Number.isFinite(publishedAt)) return false;

    const MAX_NEAR_DUPLICATE_AGE_GAP_MS = 36 * 60 * 60 * 1000;

    return retainedArticles.some(existing => {
        const existingPublishedAt = Date.parse(
            String(existing?.publishedAt || "")
        );

        if (
            !Number.isFinite(existingPublishedAt) ||
            Math.abs(publishedAt - existingPublishedAt) > MAX_NEAR_DUPLICATE_AGE_GAP_MS
        ) {
            return false;
        }

        return areNewsTitlesNearDuplicates(title, existing?.title);
    });
}

function removeNewsDuplicates(articles) {
    if (!Array.isArray(articles)) return [];

    const seenUrls = new Set();
    const seenTitles = new Set();
    const retained = [];

    for (const article of articles) {
        if (!article || typeof article !== "object") continue;

        const url = canonicalNewsUrl(article.url);
        const rawTitle = String(article.title || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
        const title = normalizeNewsTitleKey(article.title) || rawTitle;

        if (url && seenUrls.has(url)) continue;
        if (title && seenTitles.has(title)) continue;
        if (isNearDuplicateNewsArticle(article, retained)) continue;

        if (url) seenUrls.add(url);
        if (title) seenTitles.add(title);
        retained.push(article);
    }

    return retained;
}


/* =========================================================
   RENDER SELECTED NEWS CATEGORY
========================================================= */

/* =========================================================
   ALL NEWS SOURCE BALANCE
========================================================= */

function newsSourceKey(article) {
    const raw =
        String(
            article?.source ||
            article?.source_name ||
            ""
        )
            .trim()
            .toLowerCase();

    if (raw) {
        return raw.replace(
            /^www\./,
            ""
        );
    }

    try {
        return new URL(
            article?.url || ""
        ).hostname
            .toLowerCase()
            .replace(
                /^www\./,
                ""
            );
    } catch {
        return "unknown-source";
    }
}

function newsCountryKey(article) {
    const country = String(
        article?.sourceCountry ||
        article?.source_country ||
        ""
    ).trim().toUpperCase();

    return /^[A-Z]{2}$/.test(country) ? country : "";
}

function balanceCategoryNewsSources(
    articles,
    limit = 12,
    repeatPublisherPenaltyMs = 45 * 60 * 1000
) {
    const remaining = [...(Array.isArray(articles) ? articles : [])].sort(
        (a, b) => {
            const aTime = Date.parse(a?.publishedAt || "") || 0;
            const bTime = Date.parse(b?.publishedAt || "") || 0;
            return bTime - aTime;
        }
    );
    const selected = [];
    const publisherCounts = new Map();

    while (remaining.length && selected.length < limit) {
        let bestIndex = 0;
        let bestScore = -Infinity;

        remaining.forEach((article, index) => {
            const publisher = newsSourceKey(article);
            const publisherCount = publisherCounts.get(publisher) || 0;
            const publishedAt = Date.parse(article?.publishedAt || "") || 0;
            const score = publishedAt - publisherCount * repeatPublisherPenaltyMs;

            if (score > bestScore) {
                bestScore = score;
                bestIndex = index;
            }
        });

        const [article] = remaining.splice(bestIndex, 1);
        const publisher = newsSourceKey(article);
        publisherCounts.set(
            publisher,
            (publisherCounts.get(publisher) || 0) + 1
        );
        selected.push(article);
    }

    return selected;
}

function balanceAllNewsSources(
    articles,
    maxPerSource = 3,
    maxPerCountry = 8
) {
    const selected = [];
    const publisherCounts = new Map();
    const countryCounts = new Map();

    for (const article of articles) {
        const publisher = newsSourceKey(article);
        const country = newsCountryKey(article);
        const publisherCount = publisherCounts.get(publisher) || 0;
        const countryCount = country ? (countryCounts.get(country) || 0) : 0;

        if (
            publisherCount >= maxPerSource ||
            (country && countryCount >= maxPerCountry)
        ) {
            continue;
        }

        selected.push(article);
        publisherCounts.set(publisher, publisherCount + 1);

        if (country) {
            countryCounts.set(country, countryCount + 1);
        }
    }

    return selected;
}


function showNewsCategory(
    categoryName
) {

    const grid =
        document.getElementById(
            "newsGrid"
        );


    const title =
        document.getElementById(
            "newsCategoryTitle"
        );


    const count =
        document.getElementById(
            "newsCategoryCount"
        );


    if (!grid) return;


    let articles = [];


    /* =====================================================
       ALL NEWS
    ===================================================== */

    if (
        categoryName === "all"
    ) {

        Object.entries(newsData)
            .forEach(
                ([
                    sourceCategory,
                    categoryArticles
                ]) => {

                    if (
                        !Array.isArray(
                            categoryArticles
                        )
                    ) {
                        return;
                    }

                    categoryArticles.forEach(
                        article => {

                            if (
                                article &&
                                !article.newsCategory &&
                                sourceCategory !== "__meta"
                            ) {
                                article.newsCategory =
                                    String(
                                        sourceCategory
                                    )
                                        .trim()
                                        .toLowerCase();
                            }

                            articles.push(
                                article
                            );

                        }
                    );

                }
            );


        /*
         * All News:
         * remove duplicates,
         * but DO NOT limit to 12.
         */

        articles =
            removeNewsDuplicates(
                articles
            );

    }


    /* =====================================================
       INDIVIDUAL CATEGORY
    ===================================================== */

    else {

        articles =
            Array.isArray(
                newsData[categoryName]
            )
                ? newsData[categoryName]
                : [];


        /*
         * Individual category:
         * maximum 12 stories.
         */

        articles =
            removeNewsDuplicates(
                articles
            );

    }


    /* =====================================================
       NEWS QUALITY FILTER
    ===================================================== */

    articles = articles.filter(
        article => !isLowQualityNewsArticle(article)
    );

    /*
     * All News keeps its existing publisher and country balance.
     * Individual categories receive only a soft publisher-repeat
     * penalty, so fresh stories stay prominent and no publisher
     * is hard-capped when the category has fewer alternatives.
     */
    if (categoryName === "all") {
        articles =
            balanceAllNewsSources(
                sortNewsByPublishedAt(articles),
                3,
                12
            );
    } else {
        articles =
            balanceCategoryNewsSources(
                articles,
                12
            );
    }


    /* =====================================================
       CATEGORY TITLE
    ===================================================== */

    if (title) {

        title.textContent =
            NEWS_CATEGORY_LABELS[
                categoryName
            ] ||
            "📰 News";

    }


    /* =====================================================
       CATEGORY COUNT
    ===================================================== */

    if (count) {

        count.textContent =
            `${articles.length} stories`;

    }


    /* =====================================================
       RENDER
    ===================================================== */

    renderNewsCategory(
        grid,
        articles,
        categoryName === "all"
            ? null
            : 12,
        categoryName
    );

    hydrateNewsImages(
        articles,
        categoryName
    );


    /* =====================================================
       ACTIVE BUTTON
    ===================================================== */

    document
        .querySelectorAll(
            ".news-category-btn"
        )
        .forEach(button => {

            button.classList.toggle(
                "active",
                button.dataset.newsCategory ===
                    categoryName
            );

        });

}


/* =========================================================
   NEWS CATEGORY BUTTONS
========================================================= */

function initNewsCategoryButtons() {

    if (
        newsCategoryButtonsInitialized
    ) {

        return;

    }


    const buttons =
        document.querySelectorAll(
            ".news-category-btn"
        );


    buttons.forEach(button => {

        button.addEventListener(
            "click",
            () => {

                const category =
                    button.dataset.newsCategory;


                if (!category) {
                    return;
                }


                showNewsCategory(
                    category
                );

            }
        );

    });


    newsCategoryButtonsInitialized =
        true;

}


/* =========================================================
   ROLLING NEWS SNAPSHOT
========================================================= */

function newsArticleMergeKey(article) {
    const url = canonicalNewsUrl(article?.url);

    if (url) {
        return "url:" + url;
    }

    const title = normalizeNewsTitleKey(article?.title);

    return title
        ? "title:" + title
        : "";
}

function sortNewsByPublishedAt(articles) {
    return [...articles].sort(
        (a, b) => {
            const aTime =
                Date.parse(
                    a?.publishedAt || ""
                ) || 0;

            const bTime =
                Date.parse(
                    b?.publishedAt || ""
                ) || 0;

            return bTime - aTime;
        }
    );
}

function mergeRollingNewsCategory(
    previousArticles,
    freshArticles,
    limit = NEWS_MAX_CATEGORY_ARTICLES,
    now = Date.now()
) {
    const freshRecentArticles = removeNewsDuplicates(
        filterRecentNewsArticles(freshArticles, now)
    );
    const previousRecentArticles = removeNewsDuplicates(
        filterRecentNewsArticles(previousArticles, now)
    );
    const wasCategoryAlreadyFull =
        previousRecentArticles.length >= limit;
    const hasFullFreshCategory =
        freshRecentArticles.length >= limit;
    const shouldUseFullCategoryWindow =
        wasCategoryAlreadyFull || hasFullFreshCategory;

    /*
     * Full categories keep rolling on the normal 96-hour News window:
     * combine fresh and saved stories, sort newest-first, and keep 12.
     * This also recognizes a category that reached 12 by combining
     * fresh stories with retained stories during the previous refresh.
     *
     * Only underfilled categories use the stricter 48-hour window.
     */
    const freshForMerge = shouldUseFullCategoryWindow
        ? freshRecentArticles
        : removeNewsDuplicates(
            filterUnderfilledNewsArticles(freshArticles, now)
        );
    const previousForMerge = shouldUseFullCategoryWindow
        ? previousRecentArticles
        : filterUnderfilledNewsArticles(previousArticles, now);

    const merged = new Map();

    [
        ...freshForMerge,
        ...previousForMerge
    ].forEach(
        article => {
            const key =
                newsArticleMergeKey(
                    article
                );

            if (!key) {
                return;
            }

            const existing =
                merged.get(key);

            if (!existing) {
                merged.set(
                    key,
                    article
                );
                return;
            }

            /*
             * Prefer the fresh article metadata, but retain a
             * previously verified image decision when the article
             * itself is the same story.
             */
            merged.set(
                key,
                {
                    ...existing,
                    ...article,
                    newsImage:
                        article?.newsImage ||
                        existing?.newsImage
                }
            );
        }
    );

    return removeNewsDuplicates(
        sortNewsByPublishedAt(
            [...merged.values()]
        )
    ).slice(
        0,
        limit
    );
}

function mergeRollingNewsData(
    previousData,
    freshData
) {
    const merged = {
        ...(freshData || {})
    };

    const categoryNames =
        Object.keys(
            NEWS_CATEGORY_LABELS || {}
        ).filter(
            category =>
                category !== "all"
        );

    categoryNames.forEach(
        category => {
            merged[category] =
                mergeRollingNewsCategory(
                    previousData?.[category],
                    freshData?.[category],
                    12
                );
        }
    );

    /*
     * Metadata always comes from the newest upstream refresh.
     */
    merged.__meta =
        freshData?.__meta ||
        previousData?.__meta ||
        {};

    return merged;
}


function updateNewsDataAttribution(meta = {}) {
    const attribution = document.getElementById("newsDataAttribution");
    if (!attribution) return;

    const providers = {
        "GDELT DOC 2.0": {
            label: "The GDELT Project",
            url: "https://www.gdeltproject.org/"
        },
        "CheckNews API": {
            label: "CheckNews",
            url: "https://www.checknews.org/desarrolladores.php?ui=en"
        }
    };
    const provider = providers[String(meta?.provider || "").trim()];

    attribution.replaceChildren(
        document.createTextNode("Headlines and article metadata provided by ")
    );

    if (provider) {
        const link = document.createElement("a");
        link.href = provider.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = provider.label;
        attribution.append(link);
    } else {
        attribution.append(
            document.createTextNode("the active news provider")
        );
    }

    attribution.append(
        document.createTextNode(
            ". Stories link to their original publishers; third-party article text and images are not republished."
        )
    );
}


/* =========================================================
   LAST SUCCESSFUL NEWS FEED UPDATE
========================================================= */

function updateNewsLastUpdated(timestamp) {
    const element = document.getElementById("newsLastUpdated");
    if (!element) return;

    const value = Date.parse(String(timestamp || ""));
    if (!Number.isFinite(value) || value <= 0) {
        element.textContent = "Last updated: unavailable";
        element.removeAttribute("datetime");
        element.removeAttribute("title");
        return;
    }

    const date = new Date(value);
    element.textContent = "Last updated: " + date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    });
    element.setAttribute("datetime", date.toISOString());
    element.title = "Time when the shared News feed was last successfully generated, shown in your local time zone.";
}


/* =========================================================
   LOAD NEWS
========================================================= */

async function loadNews() {

    const grid =
        document.getElementById(
            "newsGrid"
        );

    if (!grid) {
        return;
    }

    if (newsLoadInProgress) {
        return;
    }

    newsLoadInProgress = true;

    const previousAccountScope =
        newsFeedAccountScope;

    newsFeedAccountScope =
        await getNewsAccountScope();

    if (
        newsFeedAccountScope !==
        previousAccountScope
    ) {
        // Never reuse a previous account's in-memory snapshot after switching
        // accounts in the same browser tab.
        newsData = {};
        newsLastSuccessfulLoadAt = 0;
    }

    if (
        Object.keys(newsData || {}).length &&
        newsLastSuccessfulLoadAt &&
        Date.now() - newsLastSuccessfulLoadAt <
            NEWS_MIN_REFRESH_INTERVAL_MS
    ) {
        showNewsCategory("all");
        newsLoadInProgress = false;
        return;
    }

    const snapshot =
        readNewsFeedSnapshot(
            newsFeedAccountScope
        );

    if (snapshot?.data) {

        newsData =
            snapshot.data;

        updateNewsDataAttribution(newsData?.__meta);
        updateNewsLastUpdated(snapshot.generatedAt || newsData?.__meta?.generatedAt);
        seedNewsImageUsageFromSnapshot();

        showNewsCategory(
            "all"
        );

    } else {

        grid.innerHTML =
            '<div class="news-loading">Loading news...</div>';

    }

    try {

        const response =
            await fetch(
                "/api/news",
                {
                    cache:
                        "default"
                }
            );

        if (!response.ok) {
            throw new Error(
                "News API error: " +
                response.status
            );
        }

        const generatedAt =
            response.headers.get(
                "X-News-Generated-At"
            );

        if (generatedAt) {
            updateNewsLastUpdated(generatedAt);
        }

        if (
            snapshot?.generatedAt &&
            generatedAt &&
            snapshot.generatedAt ===
                generatedAt
        ) {
            newsLastSuccessfulLoadAt = Date.now();
            return;
        }

        const data =
            await response.json();

        if (!data || typeof data !== "object") {
            throw new Error(
                "News API returned invalid data."
            );
        }

        newsData =
            mergeRollingNewsData(
                snapshot?.data || {},
                data
            );

        updateNewsDataAttribution(newsData?.__meta);
        updateNewsLastUpdated(newsData?.__meta?.generatedAt || generatedAt);
        seedNewsImageUsageFromSnapshot();

        writeNewsFeedSnapshot(
            newsFeedAccountScope,
            newsData?.__meta?.generatedAt ||
                generatedAt ||
                new Date().toISOString()
        );

        newsLastSuccessfulLoadAt = Date.now();

        showNewsCategory(
            "all"
        );

    } catch (error) {

        console.error(
            "Failed to load news:",
            error
        );

        if (snapshot?.data) {
            newsLastSuccessfulLoadAt = Date.now();
            return;
        }

        grid.innerHTML =
            '<div class="news-loading">Failed to load news.</div>';

        const count =
            document.getElementById(
                "newsCategoryCount"
            );

        if (count) {
            count.textContent =
                "";
        }

    } finally {
        newsLoadInProgress = false;
    }

}


/* =========================================================
   NEWS
========================================================= */

    document.documentElement.classList.remove("settings-open");

function openNews() {

    if(typeof window.hideShipTrackingSection === "function"){
        window.hideShipTrackingSection();
    }

    if (typeof window.hideWaterLevelsSection === "function") {
        window.hideWaterLevelsSection();
    }

    if (typeof window.hideCarsNavigationUi === "function") {
        window.hideCarsNavigationUi();
    } else {
        const carsSection =
            document.getElementById("carsSection");

        if (carsSection) {
            carsSection.style.display = "none";
        }
    }

    $("homePage").style.display =
        "none";


    const discountsSection =
        document.getElementById(
            "discountsSection"
        );


    if (discountsSection) {

        discountsSection.style.display =
            "none";

    }


    const cryptoSection =
        document.getElementById("cryptoSection");

    if (cryptoSection) {
        cryptoSection.style.display = "none";
    }

    const marketsSection =
        document.getElementById(
            "marketsSection"
        );


    if (marketsSection) {

        marketsSection.style.display =
            "none";

    }


    const moneySection =
        document.getElementById(
            "moneySection"
        );


    if (moneySection) {

        moneySection.style.display =
            "none";

    }


    document
        .querySelectorAll(".app")
        .forEach(x => {

            x.classList.remove(
                "active"
            );

            x.style.display =
                "none";

        });


    $("weatherSection").style.display =
        "none";


    const settingsPanel =
        $("settingsPanel");


    if (settingsPanel) {

        settingsPanel.style.display =
            "none";

    }


    $("newsSection").style.display =
        "block";


    const navLinks = $("navLinks");
    if(typeof closeNavMenuUnlessPreserved === "function"){
        closeNavMenuUnlessPreserved(navLinks);
    }


    document.documentElement.style.overflowY =
        "auto";

    document.body.style.overflowY =
        "auto";


    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });


    initNewsCategoryButtons();

    loadNews();

}
