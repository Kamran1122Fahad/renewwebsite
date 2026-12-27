// All the work shown on the site lives in this file.
//
// Add a reel:   full video in assets/clients/<slug>/reels/reel-<no>.mp4,
//               a 5 second muted loop and its first frame in assets/loops/<slug>-<no>.mp4 and .jpg,
//               then add ["<no>", "short description"] to that client.
// Add a client: copy one block in CLIENTS and change the values.
// Add a film:   add a line to FILMS and save its cover as assets/clients/talha-reviews/youtube/<id>.jpg

const CLIENTS = [
  { slug: "talhareviews-ai", name: "Talha Reviews AI", handle: "@talhareviews.ai", link: "https://www.instagram.com/talhareviews.ai/",
    reels: [["DhF4wAONkXY", "Claude runs my YouTube channel"], ["linkedin", "Claude just killed LinkedIn"], ["instagram", "Connect Claude to your Instagram"], ["visa", "Six countries' visa systems exposed"], ["ads", "Forget about Higgsfield"], ["apps", "Build your own business app"], ["challan", "The new e-challan rules"]] },
  { slug: "talha-reviews", name: "Talha Reviews", handle: "@talha__reviews", link: "https://instagram.com/talha__reviews",
    copy: "Creator partnership across short and long form, built for attention and consistent publishing.",
    reels: [["03", "3 secret Gmail settings"], ["01", "Talking head, motion typography"], ["02", "Creator-led, visual pacing"]] },
  { slug: "mr-falex", name: "Mr Falex", handle: "@mrfalex_", link: "https://instagram.com/mrfalex_",
    copy: "Documentary-minded editing with cinematic pacing, texture and character-led storytelling.",
    reels: [["03", "Daraz 12.12 sale campaign"], ["01", "Documentary, cinematic short form"], ["02", "Character-led, cinematic short form"]] },
  { slug: "rehan-scales", name: "Rehan Scales", handle: "@rehanscales", link: "https://instagram.com/rehanscales",
    copy: "Founder-led edits that keep the message clear, fast and native to each platform.",
    reels: [["01", "Founder content, retention edit"], ["02", "Tier list, platform native"], ["03", "Business insight, caption system"]] },
  { slug: "fahad-films", name: "Fahad Films", handle: "@fahadfilms.official", link: "https://instagram.com/fahadfilms.official",
    copy: "Story-led production edits shaped for entertainment, clarity and repeat viewing.",
    reels: [["01", "Commercial storytelling, retention edit"], ["02", "Story-led vertical production"]] },
];

// Talha Reviews AI reels: [Instagram code, title, views, file]
// They play on the site in Instagram's own player. To use your own video file instead, set
// file to true and add assets/clients/talhareviews-ai/reels/reel-<code>.mp4 plus
// assets/loops/talhareviews-ai-<code>.mp4 and .jpg
const AI_SLUG = "talhareviews-ai";

// Most viewed, used in the case study: the last item is what the hook does
const AI_TOP = [
  ["Dfwo-R4N_oJ", "Family vlogging se paisa banao", "1.4M", false, "Starts from a habit", "People already watch family vlogs. The hook turns that into a way to earn."],
  ["Dfy7yxotu9R", "GTA 6 aane se pehle ye kaam seekh lo", "1.2M", false, "Uses a deadline", "GTA 6 was three days away, so there was a reason to watch today."],
  ["DfjcBE6N_WR", "Sheru Bhai wali viral AI reels, sirf ek prompt se", "972K", false, "Teaches a trend", "Everyone had seen the lion reels. This one shows how to make them."],
  ["Dfe0AHMtkta", "Rs 13,000 WhatsApp message scam warning", "653K", false, "Warns first", "A message was going around on WhatsApp. The reel says what to do before you tap."],
];

// Newest first, shown in the hero
const AI_REELS = [
  ["DhQSBi9tD1a", "Claude just got scary good", "41.3K"],
  ["DhKo3jKNxob", "ChatGPT cooked your privacy", "46.6K"],
  ["DhF4wAONkXY", "This Claude skill runs my YouTube channel", "91.9K", true],
  ["DhAndgltogs", "ChatGPT 6.3 Astra is getting scary", "92.1K"],
  ["Dg40d2-tc9B", "ChatGPT edited my entire YouTube video", "45.1K"],
  ["Dg2P7JxtX3d", "ChatGPT ka naya update sab kuch badal dega", "42.1K"],
];

// YouTube videos: [id, title, views]
const FILMS = [
  ["AhFdygt6jhg", "Best 3 Ways Students Can Make Money Online in 2026", "1.7M"],
  ["ui1ctt9dM-U", "The Laziest Way to Make Money Online with AI in 2026", "388K"],
  ["VU0WNlfKuJA", "Top 3 Money Printing Skills in 2026", "346K"],
  ["YNFysGP5gAM", "The Easiest Way to Make Money Online in 2026", "277K"],
  ["SmW3Xp2qdQY", "How to Make Money with Pinterest in 2026", "255K"],
  ["OuJGN5ZfxCQ", "5 Best Ways for Students to Make Money Online in 2026", "224K"],
  ["3YRE_yZ1-1o", "How To Start E-commerce In 2026", "218K"],
  ["3sl4dondbb8", "How to Make a Shopify Store with AI (Claude)", "161K"],
  ["TmaYdCiQ9no", "How to Make Money With AI in Pakistan", "111K"],
  ["40LPTj4OIJw", "How I Made $30,000 in 30 Days With Claude AI & Shopify", "82K"],
  ["Vbg_FwDx36s", "Best Way to Make Money Online for Students in 2026", "76K"],
  ["uKtF42-I2d8", "Meet My JARVIS: AI Does Everything for Me", "68K"],
  ["8_tLSmCtuG8", "How I Made $47,000 With AI Dropshipping in 2026", "64K"],
  ["GsicvcKp92A", "The Laziest Way to Make Money Online in 2026", "57K"],
  ["6vcuRde8u7k", "This AI Agent Creates Video Ads, Product Photos & Websites", "49K"],
  ["5HoJM_Jdrjg", "How to Source Products from China for Shopify in 2026", "45K"],
  ["aUCTJZal8mU", "10 Claude AI Hacks That Will Save Time & Make You Money", "24K"],
  ["ukeQiAJO_Tg", "Rizon Dollar Card Pakistan Review", "20K"],
];

// Thumbnail wall: [YouTube id, image]
const THUMBS = [
  ["Vbg_FwDx36s", "assets/clients/talha-reviews/youtube/Vbg_FwDx36s.jpg"],
  ["6vcuRde8u7k", "assets/clients/talha-reviews/youtube/6vcuRde8u7k.jpg"],
  ["uKtF42-I2d8", "assets/clients/talha-reviews/youtube/uKtF42-I2d8.jpg"],
  ["8_tLSmCtuG8", "assets/clients/talha-reviews/youtube/8_tLSmCtuG8.jpg"],
  ["GsicvcKp92A", "assets/clients/talha-reviews/youtube/GsicvcKp92A.jpg"],
  ["3sl4dondbb8", "assets/clients/talha-reviews/youtube/3sl4dondbb8.jpg"],
  ["ukeQiAJO_Tg", "assets/clients/talha-reviews/youtube/ukeQiAJO_Tg.jpg"],
  ["YNFysGP5gAM", "assets/clients/talha-reviews/youtube/YNFysGP5gAM.jpg"],
  ["aUCTJZal8mU", "assets/clients/talha-reviews/youtube/aUCTJZal8mU.jpg"],
  ["SmW3Xp2qdQY", "assets/clients/talha-reviews/youtube/SmW3Xp2qdQY.jpg"],
  ["AhFdygt6jhg", "assets/clients/talha-reviews/youtube/AhFdygt6jhg.jpg"],
  ["OuJGN5ZfxCQ", "assets/clients/talha-reviews/youtube/OuJGN5ZfxCQ.jpg"],
  ["5HoJM_Jdrjg", "assets/clients/talha-reviews/youtube/5HoJM_Jdrjg.jpg"],
  ["1mzgjj4awEM", "assets/clients/rehan-scales/youtube/1mzgjj4awEM.jpg"],
];

// Every reel on the account when last checked (26 Dec 2026): [Instagram code, date, views]
const AI_ALL = [
  ["Da8C5GEtd7u", "2026-07-18", "306K"],
  ["Da-UUsKNrrl", "2026-07-19", "241K"],
  ["DbA4IXltgTJ", "2026-07-20", "64.7K"],
  ["DbDUl4HtTj7", "2026-07-21", "43.3K"],
  ["DbL2gu8NWfc", "2026-07-24", "67K"],
  ["DbidXRGtuqC", "2026-08-02", "102K"],
  ["DbsX_qUs8oE", "2026-08-06", "205K"],
  ["DcgWb6sTzXq", "2026-08-26", "42.1K"],
  ["Dck3fXCTp8S", "2026-08-28", "104K"],
  ["DcqEPMezIib", "2026-08-30", "69.2K"],
  ["Dd88fTDz-ax", "2026-10-01", "155K"],
  ["Dd_dVyWzkdN", "2026-10-02", "132K"],
  ["DeCPH1yTDec", "2026-10-03", "334K"],
  ["DeBpc6OzpRK", "2026-10-03", "17.5K"],
  ["DeExGwzz4b3", "2026-10-04", "169K"],
  ["DeEeUuJzm4p", "2026-10-04", "35.1K"],
  ["DeHXEGtTMZk", "2026-10-05", "39.4K"],
  ["DeJ0pNAT83d", "2026-10-06", "33.6K"],
  ["DeMKleOzw2Z", "2026-10-07", "65.4K"],
  ["DeOvxI3zTsO", "2026-10-08", "67.9K"],
  ["DeRiMLQtZ2m", "2026-10-09", "73.7K"],
  ["DeW3tvaT_BN", "2026-10-11", "1.5M"],
  ["DeZeUCFoHCp", "2026-10-12", "196K"],
  ["DeY15rOtA9S", "2026-10-12", "71.6K"],
  ["DebplqLIerX", "2026-10-13", "472K"],
  ["DejbxmZNIIX", "2026-10-16", "100K"],
  ["DemePPTNtQA", "2026-10-17", "57.1K"],
  ["Deyog9RtZr5", "2026-10-22", "20.8K"],
  ["De1d0SDtP6Q", "2026-10-23", "47.2K"],
  ["De4MititSd2", "2026-10-24", "506K"],
  ["De3c95ZtUuf", "2026-10-24", "23.2K"],
  ["De6h9MAN4gW", "2026-10-25", "122K"],
  ["De9SZn0t1xz", "2026-10-26", "310K"],
  ["De_Xm9pzxI6", "2026-10-27", "24K"],
  ["DfHslxVtj2J", "2026-10-30", "110K"],
  ["DfW_doCt_qb", "2026-11-05", "330K"],
  ["DfZiJHNtu-R", "2026-11-06", "236K"],
  ["DfcJe6INsBW", "2026-11-07", "513K"],
  ["Dfe0AHMtkta", "2026-11-08", "653K"],
  ["DfhmKU0Nklq", "2026-11-09", "63.9K"],
  ["DfkCZTKtD2N", "2026-11-10", "46.7K"],
  ["Dfj0xFata-z", "2026-11-10", "55.7K"],
  ["DfjcBE6N_WR", "2026-11-10", "972K"],
  ["DfmtfqptEQZ", "2026-11-11", "38.1K"],
  ["DfmE1uoN4Fz", "2026-11-11", "44.9K"],
  ["Dfwo-R4N_oJ", "2026-11-15", "1.4M"],
  ["DfwLkalNNre", "2026-11-15", "596K"],
  ["Dfy7yxotu9R", "2026-11-16", "1.2M"],
  ["Df1c8y0NkGX", "2026-11-17", "141K"],
  ["Df4zZ0FzRzv", "2026-11-18", "138K"],
  ["DgAZRp6Niro", "2026-11-21", "226K"],
  ["DgCkR4QtqWN", "2026-11-22", "53.9K"],
  ["DgKjcgutJfV", "2026-11-25", "51.6K"],
  ["DgMwUJetkfm", "2026-11-26", "60.2K"],
  ["DgSMmE3tFnj", "2026-11-28", "66.9K"],
  ["DgUqnOEtS9Z", "2026-11-29", "42.9K"],
  ["DgZg7Ryt_6Z", "2026-12-01", "81.8K"],
  ["DgiFqM8NKwE", "2026-12-04", "36.5K"],
  ["Dghxtk_twS-", "2026-12-04", "26.3K"],
  ["Dgm0fumIKlZ", "2026-12-06", "182K"],
  ["DgrwWXZMcSZ", "2026-12-08", "208K"],
  ["DgxbRNXt7rF", "2026-12-10", "56.2K"],
  ["Dg0FPdzNi2i", "2026-12-11", "40.8K"],
  ["Dg2P7JxtX3d", "2026-12-12", "42.1K"],
  ["Dg40d2-tc9B", "2026-12-13", "45.1K"],
  ["DhAndgltogs", "2026-12-16", "92.1K"],
  ["DhF4wAONkXY", "2026-12-18", "91.9K"],
  ["DhKo3jKNxob", "2026-12-20", "46.6K"],
  ["DhQSBi9tD1a", "2026-12-22", "41.3K"],
];

// Plans shown in the drawer, the plan list and the booking form
const PLANS = {
  system: { pack: "Full system", note: "Writing, AI avatar and editing", cards: [
    { name: "System 10", price: "$1,200", per: "10 reels, $120 each", items: ["Topics and scripts", "AI avatar and voice", "Captions, basic motion", "1 revision round"] },
    { name: "System 20", price: "$2,200", per: "20 reels, $110 each", items: ["Topics and scripts", "AI avatar and voice", "Advanced motion, sound", "2 revision rounds", "Priority delivery"] },
    { name: "System 30", price: "$3,000", per: "30 reels, $100 each", items: ["Topics and scripts", "AI avatar and voice", "Advanced motion, sound", "2 revision rounds", "Priority support"] },
  ] },
  edit: { pack: "Edit only", note: "You film, I edit", cards: [
    { name: "Basic", price: "$800", per: "10 talking-head reels", items: ["Captions, clean pacing", "Basic motion", "1 revision round", "Standard delivery"] },
    { name: "Growth", price: "$1,800", per: "20 talking-head reels", items: ["Advanced motion", "Sound design", "2 revision rounds", "Priority delivery"] },
    { name: "Premium", price: "$3,000", per: "30 reels, 5 YouTube videos", items: ["Advanced motion, sound", "Clipping", "Priority support"] },
  ] },
};

// The diaries in the studio drawer. "stats" holds up to four [number, what it is] pairs,
// "jobs" the work done for them, "shots" up to three pictures taped onto the page.
const DIARIES = [
  { slug: "talhareviews-ai", name: "Talha Reviews AI", tag: "Instagram, AI avatar reels", handle: "@talhareviews.ai", since: "July 2026",
    face: "assets/clients/talhareviews-ai/profile/avatar-full.jpg", did: "I run the account from the topic to the finished edit.",
    jobs: ["Topic research", "Script writing", "AI avatar and voice", "Motion, captions, sound"],
    stats: [["69", "reels since July"], ["13.8M", "total reel views"], ["1.5M", "top reel"], ["60K", "followers"]],
    shots: ["assets/thumbnails/ai-Dfwo-R4N_oJ.jpg", "assets/thumbnails/ai-Dfy7yxotu9R.jpg", "assets/thumbnails/ai-DhQSBi9tD1a.jpg"] },
  { slug: "talha-reviews", name: "Talha Reviews", tag: "YouTube and reels", handle: "@talha__reviews", since: "",
    face: "assets/clients/talha-reviews/profile/avatar-full.jpg", did: "Long videos, reels and thumbnails, edited to hold attention.",
    jobs: ["YouTube editing", "Reels", "Thumbnails", "Motion graphics"],
    stats: [["253M+", "views since March 2025"], ["1.6M", "TikTok followers"], ["568K", "YouTube subs"], ["246K", "Insta followers"]],
    shots: ["assets/loops/talha-reviews-03.jpg", "assets/loops/talha-reviews-01.jpg", "assets/loops/talha-reviews-02.jpg"] },
  { slug: "rehan-scales", name: "Rehan Scales", tag: "Founder content", handle: "@rehanscales", since: "",
    face: "assets/clients/rehan-scales/profile/avatar-full.jpg", did: "Founder-led edits that keep the message clear, fast and native to each platform.",
    jobs: ["Founder reels", "Animated captions", "Retention editing", "Thumbnail"],
    stats: [["3", "reels here"], ["1", "thumbnail"]],
    shots: ["assets/loops/rehan-scales-01.jpg", "assets/loops/rehan-scales-02.jpg", "assets/loops/rehan-scales-03.jpg"] },
  { slug: "mr-falex", name: "Mr Falex", tag: "Documentary reels", handle: "@mrfalex_", since: "",
    face: "assets/clients/mr-falex/profile/avatar-full.jpg", did: "Documentary-minded editing with cinematic pacing and character-led stories.",
    jobs: ["Documentary reels", "Cinematic pacing", "Captions", "Motion graphics"],
    stats: [["3", "reels here"]],
    shots: ["assets/loops/mr-falex-01.jpg", "assets/loops/mr-falex-02.jpg", "assets/loops/mr-falex-03.jpg"] },
  { slug: "fahad-films", name: "Fahad Films", tag: "Commercial reels", handle: "@fahadfilms.official", since: "",
    face: "assets/clients/fahad-films/profile/avatar-full.jpg", did: "Story-led production edits shaped for entertainment, clarity and repeat viewing.",
    jobs: ["Commercial reels", "Story editing", "Captions", "Motion graphics"],
    stats: [["2", "reels here"]],
    shots: ["assets/loops/fahad-films-01.jpg", "assets/loops/fahad-films-02.jpg"] },
];

// The laptop dashboard. It adds everything up from AI_ALL, AI_TOP and FILMS.
// Talha Reviews: public view counts on everything posted from March 2025, read on 27 Dec 2026.
// Each month is [TikTok, Instagram, YouTube] in thousands, by posting date.
const TALHA = {
  checked: "27 Dec 2026", from: "2025-03",
  months: [
    [9500, 1382, 0], [7500, 1982, 1289], [6302, 3063, 413], [7400, 9496, 959], [9395, 1553, 1793], [9393, 16753, 883], [7369, 9225, 61], [6925, 3653, 348], [5700, 1375, 137], [5006, 6699, 0],
    [6294, 1904, 101], [935, 4126, 46], [12782, 8721, 621], [5476, 4539, 0], [963, 1645, 799], [15624, 0, 85], [8143, 602, 842], [9371, 2027, 71], [762, 1615, 140], [4176, 5152, 59], [8434, 2621, 730], [5041, 3449, 305],
  ],
};
const PROGRESS = { talha: TALHA, ai: AI_ALL, top: AI_TOP };

// Sticky notes on the studio wall. As soon as one review has text, the wall shows only real reviews.
// "text" must hold words the client really sent.
const REVIEWS = [
  { name: "Talha Reviews", text: "" },
  { name: "Rehan Scales", text: "" },
  { name: "Mr Falex", text: "" },
  { name: "Fahad Films", text: "" },
];
// Until then: Kamran's own notes about each client, the same lines as on the previous site.
// These are his words, so the wall is titled that way and they carry no quote marks.
const MY_NOTES = [
  { name: "Talha Reviews", text: "A long-term creator partnership built around pacing, motion and edits that hold attention." },
  { name: "Rehan Scales", text: "Sharp founder content designed to turn expertise into a strong personal brand." },
  { name: "Mr Falex", text: "Cinematic documentary energy, compressed into short-form stories with a point of view." },
  { name: "Fahad Films", text: "Story-led production edits shaped for entertainment, clarity and repeat viewing." },
];
