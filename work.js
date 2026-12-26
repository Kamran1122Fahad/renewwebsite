// All the work shown on the site lives in this file.
//
// Add a reel:   full video in assets/clients/<slug>/reels/reel-<no>.mp4,
//               a 5 second muted loop and its first frame in assets/loops/<slug>-<no>.mp4 and .jpg,
//               then add ["<no>", "short description"] to that client.
// Add a client: copy one block in CLIENTS and change the values.
// Add a film:   add a line to FILMS and save its cover as assets/clients/talha-reviews/youtube/<id>.jpg

const CLIENTS = [
  { slug: "talha-reviews", name: "Talha Reviews", handle: "@talha__reviews", link: "https://instagram.com/talha__reviews",
    copy: "Creator partnership across short and long form, built for attention and consistent publishing.",
    reels: [["03", "3 secret Gmail settings"], ["01", "Talking head, motion typography"], ["02", "Creator-led, visual pacing"]] },
  { slug: "rehan-scales", name: "Rehan Scales", handle: "@rehanscales", link: "https://instagram.com/rehanscales",
    copy: "Founder-led edits that keep the message clear, fast and native to each platform.",
    reels: [["01", "Founder content, retention edit"], ["02", "Tier list, platform native"], ["03", "Business insight, caption system"]] },
  { slug: "mr-falex", name: "Mr Falex", handle: "@mrfalex_", link: "https://instagram.com/mrfalex_",
    copy: "Documentary-minded editing with cinematic pacing, texture and character-led storytelling.",
    reels: [["01", "Documentary, cinematic short form"], ["02", "Character-led, cinematic short form"]] },
  { slug: "fahad-films", name: "Fahad Films", handle: "@fahadfilms.official", link: "https://instagram.com/fahadfilms.official",
    copy: "Story-led production edits shaped for entertainment, clarity and repeat viewing.",
    reels: [["01", "Commercial storytelling, retention edit"], ["02", "Story-led vertical production"]] },
];

// Talha Reviews AI reels, shown first in the hero: [Instagram code, title, views, file]
// Set file to true once the video is in assets/clients/talhareviews-ai/reels/reel-<code>.mp4
// and its loop and first frame are in assets/loops/talhareviews-ai-<code>.mp4 and .jpg
const AI_SLUG = "talhareviews-ai";
const AI_REELS = [
  ["DemePPTNtQA", "Clone any paid app for free", "53.4K"],
  ["De1d0SDtP6Q", "Claude Duet: AI that works while you sleep", "44.7K"],
  ["DfmE1uoN4Fz", "iPhone users ke liye zaroori warning", "40.9K"],
  ["DfmtfqptEQZ", "Adobe MAX 2026: ek click mein editing", "34.6K"],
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
