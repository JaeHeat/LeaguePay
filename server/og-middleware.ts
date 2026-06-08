import { type Request, type Response, type NextFunction } from "express";
import fs from "fs";
import path from "path";
import { storage } from "./storage";

const BOT_USER_AGENTS = [
  "facebookexternalhit",
  "Facebot",
  "Twitterbot",
  "Slackbot",
  "LinkedInBot",
  "Discordbot",
  "WhatsApp",
  "TelegramBot",
  "Googlebot",
  "bingbot",
  "Sleeperbot",
  "Embedly",
  "Pinterest",
  "vkShare",
  "redditbot",
];

function isBot(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  return BOT_USER_AGENTS.some((bot) => userAgent.toLowerCase().includes(bot.toLowerCase()));
}

function getBaseUrl(req: Request): string {
  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
  return `${protocol}://${host}`;
}

function injectOgTags(html: string, tags: Record<string, string>): string {
  const metaTags = Object.entries(tags)
    .map(([property, content]) => `    <meta property="${property}" content="${escapeHtml(content)}" />`)
    .join("\n");

  return html.replace("</head>", `${metaTags}\n  </head>`);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getHtmlTemplate(): string {
  const prodPath = path.resolve(__dirname, "public", "index.html");
  const devPath = path.resolve(__dirname, "..", "client", "index.html");

  if (fs.existsSync(prodPath)) {
    return fs.readFileSync(prodPath, "utf-8");
  }
  if (fs.existsSync(devPath)) {
    return fs.readFileSync(devPath, "utf-8");
  }
  return "";
}

export function ogMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!isBot(req.headers["user-agent"])) {
    return next();
  }

  const url = req.path;

  if (url.match(/^\/trade-calculator\/[a-zA-Z0-9_-]+$/)) {
    const shareCode = url.split("/trade-calculator/")[1];
    handleTradeOg(req, res, shareCode);
    return;
  }

  if (url.match(/^\/valuation\/[a-zA-Z0-9_-]+$/)) {
    const shareCode = url.split("/valuation/")[1];
    handleValuationOg(req, res, shareCode);
    return;
  }

  if (url.match(/^\/marketplace\/[a-zA-Z0-9_-]+$/) && !url.includes("claim-success")) {
    const listingId = url.split("/marketplace/")[1];
    handleMarketplaceOg(req, res, listingId);
    return;
  }

  next();
}

async function handleTradeOg(req: Request, res: Response, shareCode: string) {
  try {
    const result = await storage.getTradeResultByShareCode(shareCode);
    if (!result) {
      return res.redirect(301, "/trade-calculator");
    }

    const baseUrl = getBaseUrl(req);
    const html = getHtmlTemplate();
    if (!html) {
      return res.redirect(301, "/trade-calculator");
    }

    const sideANames = result.teamAAssets?.players?.map((p: any) => p.name).slice(0, 3).join(", ") || "Team A";
    const sideBNames = result.teamBAssets?.players?.map((p: any) => p.name).slice(0, 3).join(", ") || "Team B";
    const verdict = result.verdict || `${result.winner === "A" ? "Team A" : result.winner === "B" ? "Team B" : "Even"} wins the trade`;

    const tags: Record<string, string> = {
      "og:title": `Trade Analysis: ${sideANames} vs ${sideBNames}`,
      "og:description": verdict,
      "og:type": "website",
      "og:url": `${baseUrl}/trade-calculator/${shareCode}`,
      "og:site_name": "LeaguePay Dynasty Trade Calculator",
      "twitter:card": "summary",
      "twitter:title": `Trade Analysis: ${sideANames} vs ${sideBNames}`,
      "twitter:description": verdict,
    };

    const modifiedHtml = injectOgTags(html, tags);
    res.status(200).set({ "Content-Type": "text/html" }).end(modifiedHtml);
  } catch (error) {
    console.error("OG middleware trade error:", error);
    res.redirect(301, "/trade-calculator");
  }
}

async function handleValuationOg(req: Request, res: Response, shareCode: string) {
  try {
    const result = await storage.getValuationResultByShareCode(shareCode);
    if (!result) {
      return res.redirect(301, "/valuation");
    }

    const baseUrl = getBaseUrl(req);
    const html = getHtmlTemplate();
    if (!html) {
      return res.redirect(301, "/valuation");
    }

    const leagueName = result.leagueName || "Dynasty League";
    const isLeagueWide = (result.archetype as string) === "league_wide";
    let description: string;

    if (isLeagueWide && Array.isArray(result.rosterBreakdown)) {
      const teamCount = (result.rosterBreakdown as any[]).length;
      description = `${teamCount}-team dynasty league valuation. See how every team ranks.`;
    } else {
      description = `${result.teamName || result.ownerName || "Team"} valued at ${result.totalValue?.toLocaleString() || "N/A"} points. Archetype: ${result.archetype}.`;
    }

    const tags: Record<string, string> = {
      "og:title": `${leagueName} - Dynasty Valuation`,
      "og:description": description,
      "og:type": "website",
      "og:url": `${baseUrl}/valuation/${shareCode}`,
      "og:site_name": "LeaguePay Dynasty Valuation",
      "twitter:card": "summary",
      "twitter:title": `${leagueName} - Dynasty Valuation`,
      "twitter:description": description,
    };

    const modifiedHtml = injectOgTags(html, tags);
    res.status(200).set({ "Content-Type": "text/html" }).end(modifiedHtml);
  } catch (error) {
    console.error("OG middleware valuation error:", error);
    res.redirect(301, "/valuation");
  }
}

async function handleMarketplaceOg(req: Request, res: Response, listingId: string) {
  try {
    const listing = await storage.getMarketplaceListing(listingId);
    if (!listing) {
      return res.redirect(301, "/marketplace");
    }

    const baseUrl = getBaseUrl(req);
    const html = getHtmlTemplate();
    if (!html) {
      return res.redirect(301, "/marketplace");
    }

    const buyIn = `$${(listing.buyIn / 100).toFixed(0)}`;
    const formatLabel = listing.format.charAt(0).toUpperCase() + listing.format.slice(1);
    const sportLabel = listing.sport.toUpperCase();
    const spotsText = `${listing.spotsAvailable} spot${listing.spotsAvailable !== 1 ? "s" : ""} available`;
    const description = `${sportLabel} ${formatLabel} league - ${buyIn} buy-in - ${spotsText}`;

    const tags: Record<string, string> = {
      "og:title": `${listing.title} - LeaguePay Marketplace`,
      "og:description": description,
      "og:type": "website",
      "og:url": `${baseUrl}/marketplace/${listingId}`,
      "og:site_name": "LeaguePay Marketplace",
      "twitter:card": "summary",
      "twitter:title": `${listing.title} - LeaguePay Marketplace`,
      "twitter:description": description,
    };

    const modifiedHtml = injectOgTags(html, tags);
    res.status(200).set({ "Content-Type": "text/html" }).end(modifiedHtml);
  } catch (error) {
    console.error("OG middleware marketplace error:", error);
    res.redirect(301, "/marketplace");
  }
}
