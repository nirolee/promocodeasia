/**
 * 码的时效判定。
 *
 * 为什么单独一个文件：过期判定要在三个地方用同一套口径——首页的计数、品牌页的渲染、
 * 以及页面里的客户端兜底脚本。写散了迟早会出现「首页说有 7 组、点进去只有 1 组」。
 *
 * 为什么「今天」要指定 Asia/Taipei：开发机时区是 JST（比台北快 1 小时），
 * CI 机器多半是 UTC（比台北慢 8 小时）。不钉死时区的话，同一份数据在不同机器上
 * build 出来的结果会差一天——正好卡在「9-30 失效」这种边界上。
 */
import type { Brand, Code } from '../data/brands';

/** 台北时区的今天，YYYY-MM-DD。与 scripts/lint-codes.mjs 保持同一口径。 */
export function todayTW(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map(k => parts.find(p => p.type === k)!.value).join('-');
}

/** 官方标注的失效日已过 = 过期。没标失效日的码不算过期（多数码不标）。 */
export function isExpired(c: Code, today: string = todayTW()): boolean {
  return !!c.expiresAt && c.expiresAt < today;
}

/** 距离失效日还有几天。0 = 今天是最后一天；负数 = 已过期。 */
export function daysUntil(date: string, today: string = todayTW()): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
}

/** 距今天几天前核对的。 */
export function daysSince(date: string, today: string = todayTW()): number {
  return Math.round((Date.parse(today) - Date.parse(date)) / 86400000);
}

/**
 * 超过这个天数没重新核对，就把「✓ 已核对」降级成「⚠ 可能已更新」。
 *
 * 30 天的依据：站上占比最大的那批是银行合作码，KKday 自己在页面上写了
 * 「此碼每月更換」（见 brands.ts 里 SKBINF7509 的 restriction）。也就是说
 * 一个月没复核的银行码，本来就该默认当作不可信——即使它没标失效日。
 * 这类码不能直接删（可能还有效），但不能继续挂着绿色的「已核对」。
 */
export const STALE_AFTER_DAYS = 30;

export function isStale(c: Code, today: string = todayTW()): boolean {
  return daysSince(c.verifiedAt, today) > STALE_AFTER_DAYS;
}

export type ReviewState = 'reviewed' | 'pending' | 'expired' | 'soldOut';

/** 截止日、售罄、核对时效分开。换月或找不到依据不能推断活动已结束。 */
export function reviewState(c: Code, today = todayTW()): ReviewState {
  return dateState(reviewDates(c), today);
}

export function byReview(codes: Code[], today = todayTW()): Record<ReviewState, Code[]> {
  const groups: Record<ReviewState, Code[]> = { reviewed: [], pending: [], expired: [], soldOut: [] };
  for (const c of codes) groups[reviewState(c, today)].push(c);
  return groups;
}

// 仅向浏览器传日期和判定所需的布尔值，历史码及其营销链接不进入动态计数数据。
export function reviewDates(c: Code) {
  const missing = !['TW', 'HK'].includes(c.region ?? '') || !c.restriction?.trim()
    || !/^https:\/\/[^/]+/.test(c.source || '');
  return { verifiedAt: c.verifiedAt, expiresAt: c.expiresAt, versionEnd: versionEnd(c) ?? undefined,
    startMonth: c.officialVersion, missing: missing || undefined, soldOut: c.availability === 'sold_out' || undefined };
}

export function dateState(d: ReturnType<typeof reviewDates>, today = todayTW()): ReviewState {
  if (d.expiresAt && d.expiresAt < today) return 'expired';
  if (d.soldOut) return 'soldOut';
  if (d.missing || (d.startMonth && d.startMonth > today.slice(0, 7))
    || (d.versionEnd && d.versionEnd < today)) return 'pending';
  if (d.verifiedAt > today || !(daysSince(d.verifiedAt, today) <= STALE_AFTER_DAYS)) return 'pending';
  return 'reviewed';
}

/** 仅近期核对过的地区条款允许推荐和复制。 */
export function liveCodes(b: Brand, today: string = todayTW()): Code[] {
  return byReview(b.codes, today).reviewed;
}

/** 已售罄商品的碼保留官方出處，但不能算進可用碼。 */
export function soldOutCodes(b: Brand, today: string = todayTW()): Code[] {
  return b.codes.filter((c) => c.availability === 'sold_out' && !isExpired(c, today));
}

/** 尚未明确截止的活动记录，包括只有历史出处的条目。 */
export function campaignRecords(b: Brand, today = todayTW()): Brand['campaigns'] {
  return b.campaigns.filter((c) => !c.expiresAt || c.expiresAt >= today);
}

export function liveCampaigns(b: Brand, today: string = todayTW()): Brand['campaigns'] {
  return campaignRecords(b, today).filter(c => c.verifiedAt && c.verifiedAt <= today
    && daysSince(c.verifiedAt, today) <= STALE_AFTER_DAYS && c.source);
}

/** 已过期、被摘掉的码。用来在空态里说明「上一组什么时候失效的」。 */
export function expiredCodes(b: Brand, today: string = todayTW()): Code[] {
  return b.codes.filter((c) => isExpired(c, today));
}

/**
 * 这个品牌页有没有实质内容 —— 有可用的码，或有进行中的活动。
 *
 * 为什么需要它（2026-09-21）：7 个品牌页里有 4 个（Trip.com / Surfshark / NordVPN /
 * CASETiFY）既没有码也没有活动，正文只剩「目前沒有公開碼」加一句品牌介绍。
 * 这种页诚实但不值得参与排名：让它进索引，等于用站点权重去养一批空壳。
 * 所以两处共用这个判据 —— 页面据此输出 noindex，sitemap 据此把它排除。
 *
 * 仍有历史资料及官方出处的待复核页面保留原入口，避免因维护排期改变索引策略。
 */
export function hasSubstance(brand: Brand, today: string = todayTW()): boolean {
  const groups = byReview(brand.codes, today);
  return groups.reviewed.length + groups.pending.length + campaignRecords(brand, today).length > 0;
}

/** 台北时区的今天是星期几，0=周一 … 6=周日。与 Code.weekday 同一口径。
 *  注意：静态站只在 push 时 build，所以页面上还要在客户端重算一次，
 *  否则「今天可用」会停在最后一次构建那天——和失效倒数是同一个坑。 */
export function weekdayTW(today: string = todayTW()): number {
  return (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7;
}

/** 按「谁能用」给码排序并分组：先分付款方式，卡名相同的排在一起。
 *  没有 card 的（按类别/星期限定的）排在后面，保持原顺序。 */
export function groupByCard(codes: Code[]): { card: string; codes: Code[] }[] {
  const m = new Map<string, Code[]>();
  for (const c of codes) {
    if (!c.card) continue;
    if (!m.has(c.card)) m.set(c.card, []);
    m.get(c.card)!.push(c);
  }
  return [...m.entries()].map(([card, codes]) => ({ card, codes }));
}

/**
 * 「N 月版」码的月底日期，YYYY-MM-DD。只对填了 officialVersion 且没有 expiresAt 的码有意义。
 * 不是失效日 —— 官方没公布失效日，这只是「官方页说每月换版」推出来的换版时点。
 */
export function versionEnd(c: Code): string | null {
  if (!c.officialVersion || c.expiresAt) return null;
  const [y, m] = c.officialVersion.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();   // 下个月第 0 天 = 本月最后一天
  return `${c.officialVersion}-${String(last).padStart(2, '0')}`;
}

/** 已过月底、新版尚未核对：要把「✓ 已核對」降成警告，但**不下架**——码可能还有效，只是我们不知道。 */
export function versionStale(c: Code, today: string = todayTW()): boolean {
  const end = versionEnd(c);
  return !!end && end < today;
}

/** 'YYYY-MM' → 显示用的「9 月」。 */
export function versionLabel(v: string): string {
  return `${Number(v.slice(5, 7))} 月`;
}

/**
 * 這組碼是不是「全站／海外全商品」類 —— 也就是沒綁定商品類別、理論上連 eSIM 這種低單價的數位商品都能用的碼。
 *
 * 為什麼用 benefit 文字判斷而不加欄位：Klook、KKday 官方頁本來就是用「海外全商品」「全站商品」「全球商品」
 * 這些字眼標範圍的，我們照抄進 benefit；再加一個欄位等於同一件事寫兩遍，月底換版時還得同步兩處。
 * 排除項是官方寫明只限某類商品的（飯店、鐵路、行程體驗），那些名字裡也帶「全球」，不能只看前綴。
 */
export function isSitewide(c: Code): boolean {
  const scope = /全站|海外全商品|全海外商品|海外商品|全球商品/.test(c.benefit);
  const limited = /飯店|住宿|鐵路|新幹線|高鐵|機加酒|行程|體驗|交通|租車|機場接送/.test(c.benefit + (c.category ?? ''));
  return scope && !limited;
}
