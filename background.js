const TENOR_API_URL = "https://api.tenor.com/v1";
const TENOR_API_KEY = "3Z0688EVWYKH";
const EMPTY_GIF = {
  url: "",
  width: 0,
  height: 0,
  byte_count: 0,
  size_limit_exceeded: false,
  still_image_url: "",
};

const FILE_SIZE_LIMIT = 15000000; // a bit less than 15 MB bcuz X kinda sucks

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.product === "chat") {
    if (msg.action === "trending") {
      fetchChatTrending().then(sendResponse);
      return true;
    }

    if (msg.action === "search") {
      fetchChatSearch(msg.query || "").then(sendResponse);
      return true;
    }
  }

  if (msg.product === "timeline") {
    if (msg.action === "trending") {
      fetchTimelineTrending().then(sendResponse);
      return true;
    }

    if (msg.action === "search") {
      fetchTimelineSearch(msg.query || "").then(sendResponse);
      return true;
    }
  }
});

async function fetchTenorSearch(query) {
  const params = new URLSearchParams({
    key: TENOR_API_KEY,
    q: query || "",
    limit: "50",
    media_filter: "default",
  });
  const res = await fetch(`${TENOR_API_URL}/search?${params}`);
  return res.json();
}

async function fetchChatTrending() {
  let items = [];

  try {
    const data = await fetchTenorSearch();
    items = transformChatGifItems(data);
  } catch {}

  return {
    data: {
      gif_enumerate_category_slice: {
        __typename: "GifEnumerateCategorySlice",
        items,
      },
    },
  };
}

async function fetchTimelineTrending() {
  let items = [];

  try {
    const data = await fetchTenorSearch();
    items = transformTimelineGifItems(data);
  } catch {}

  return {
    data: {
      gif_enumerate_category_slice: {
        items,
      },
    },
  };
}

async function fetchChatSearch(query) {
  let items = [];

  try {
    const data = await fetchTenorSearch(query);
    items = transformChatGifItems(data);
  } catch {}

  return {
    data: {
      gif_search_slice: {
        __typename: "GifSearchSlice",
        items,
      },
    },
  };
}

async function fetchTimelineSearch(query) {
  let items = [];

  try {
    const data = await fetchTenorSearch(query);
    items = transformTimelineGifItems(data);
  } catch {}

  return {
    data: {
      gif_search_slice: {
        items,
      },
    },
  };
}

function transformChatGifItems(tenor) {
  return (tenor.results || []).map((r) => {
    const { gif, thumbnail_images } = selectBestMediaForResult(r);
    const item = {
      __typename: "GifItem",
      full_image: {
        __typename: "GifImage",
        height: gif.height,
        url: gif.url,
        width: gif.width,
      },
      id: `tenor_${r.id}`,
      preview_image: {
        __typename: "GifImage",
        height: gif.height,
        url: gif.url,
        width: gif.width,
      },
      thumbnail_images: thumbnail_images.map((img) => ({
        __typename: "GifImage",
        url: img.url,
      })),
    };
    console.log("gif item:", JSON.stringify(item, null, 2));
    return item;
  });
}

function transformTimelineGifItems(tenor) {
  return (tenor.results || []).map((r) => {
    const { gif, thumbnail_images } = selectBestMediaForResult(r);
    const item = {
      full_image: {
        height: gif.height,
        url: gif.url,
        width: gif.width,
      },
      id: `tenor_${r.id}`,
      thumbnail_images: thumbnail_images.map((img) => ({
        url: img.url,
      })),
    };
    console.log("gif item:", JSON.stringify(item, null, 2));
    return item;
  });
}

function selectBestMediaForResult(r) {
  const m = r.media?.[0] || {};

  // see https://tenor.com/gifapi/documentation#responseobjects-gifformat for reference
  const mediaCandidates = ["gif", "mediumgif", "tinygif", "nanogif"].map(
    (key) => mediaObj(m[key]),
  );

  const gif =
    mediaCandidates.find(
      (candidate) => candidate.byte_count > 0 && !candidate.size_limit_exceeded,
    ) || EMPTY_GIF;

  const thumbnail_images = mediaCandidates.filter(
    (candidate) => candidate.byte_count > 0,
  );

  return { gif, thumbnail_images };
}

function mediaObj(m) {
  if (!m?.url) return EMPTY_GIF;

  return {
    url: m.url,
    width: m.dims?.[0] || 0,
    height: m.dims?.[1] || 0,
    byte_count: m.size || 0,
    size_limit_exceeded: m.size > FILE_SIZE_LIMIT,
    still_image_url: m.preview || m.url,
  };
}
