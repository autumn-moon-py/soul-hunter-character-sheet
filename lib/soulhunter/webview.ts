/** 常见 App 内置浏览器（WebView）的 UA 标记 */
const WEBVIEW_MARKERS = [
  /MicroMessenger/i, // 微信
  /AlipayClient/i, // 支付宝
  /\bQQ\//i, // QQ 内置浏览器
  /Weibo/i,
  /DingTalk/i,
  /Lark|Feishu/i,
  /; wv\)/i, // Android WebView
  /\bWebView\b/i,
  /\bFBAN\b|\bFBAV\b/i, // Facebook
  /Instagram/i,
  /\bLine\//i,
  /Snapchat/i,
  /\bTwitter\b/i,
  /\bBytedanceWebview\b|\bdouyin\b|\baweme\b/i,
];

/**
 * 判断是否在 App 内置浏览器中打开。
 * iOS 上 WKWebView 的 UA 缺少 Safari 标记；独立 PWA 不算 WebView。
 */
export function isWebViewUserAgent(
  userAgent: string,
  standalone = false,
): boolean {
  if (!userAgent) return false;
  if (WEBVIEW_MARKERS.some((pattern) => pattern.test(userAgent))) return true;

  const isIOS = /iPhone|iPad|iPod/i.test(userAgent);
  if (!isIOS || standalone) return false;
  return !/Safari\//i.test(userAgent) && !/CriOS|FxiOS|EdgiOS/i.test(userAgent);
}
