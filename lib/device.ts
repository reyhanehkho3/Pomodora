export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const ua = userAgent;

  let browser = "";
  if (/Edg\//.test(ua) || /\bEdge\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua) || /\bOpera\b/.test(ua)) browser = "Opera";
  else if (/Firefox\//.test(ua) || /\bFxiOS\//.test(ua)) browser = "Firefox";
  else if (/Chrome\//.test(ua) || /\bCriOS\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = "Safari";
  else if (/curl\//.test(ua)) browser = "curl";

  let os = "";
  if (/iPhone|iPod/.test(ua)) os = "iPhone";
  else if (/iPad/.test(ua)) os = "iPad";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Windows/.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/CrOS/.test(ua)) os = "ChromeOS";
  else if (/Linux/.test(ua)) os = "Linux";

  if (browser && os) return `${browser} on ${os}`;
  if (browser) return browser;
  if (os) return os;
  return "Unknown device";
}
