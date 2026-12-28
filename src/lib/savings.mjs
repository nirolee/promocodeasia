// 金額一律採整數分。每一步在結算時四捨五入，避免 1.005 的浮點誤差。
export function cents(raw, allowZero = false) {
  const value = String(raw ?? '').normalize('NFKC').trim();
  if (!/^(?:\d{1,7}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, part = ''] = value.replaceAll(',', '').split('.');
  const n = Number(whole) * 100 + Number(part.padEnd(2, '0'));
  return n <= 100000000 && (allowZero || n > 0) ? n : null;
}
const fmt = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
export const cash = (n, unit = 'NT$') => unit + fmt.format(n / 100);
const pct = (a,b) => fmt.format(a * 100 / b) + '%';
export function rate(raw) {
  const s = String(raw ?? '').normalize('NFKC').trim().replace(/折$/, '');
  if (!/^(?:[1-9](?:\.\d)?|[1-9]\d|10\.0)$/.test(s)) return null;
  return Number(s) <= 10 ? Math.round(Number(s)*10) : Number(s);
}
const rounded = (n,d) => Math.floor((n+Math.floor(d/2))/d);
const pay = (n,r) => rounded(n*r,100);
export function savings(m, v) {
  const p=cents(v.price);
  if (p===null) return {error:'金額請填 0.01 至 1,000,000，最多兩位小數。'};
  const a = rate(v.rate), b=rate(v.again);
  let base=p, cost=p, tip='', label='折後實付', lines=[];
  if (['simple','stack','compare','reverse'].includes(m) && !a)
    return {error:'請填 1 到 10 折，或輸入 85 代表 85 折。'};
  if (m==='simple' || m==='stack') {
    if (m==='stack' && !b) return {error:'請填第二次折數，例如 9。'};
    const first=pay(p,a);
    cost=m==='stack'?pay(first,b):first;
    lines=[['第一折後',cash(first)]];
    if(m==='stack') lines.push(['再折一次',cash(cost)]);
    tip=cash(p)+' × '+a+'%'+(m==='stack'?' × '+b+'%':'')+'，相當於原價的 '+pct(cost,p)+'。';
  } else if (m==='reverse') {
    base=rounded(p*100,a);
    label='推算原價';
    lines=[['折後已付',cash(p)]];
    tip=cash(p)+' ÷ '+a+'%。若商店已取整，回推值可能有些微差異。';
  } else if (m==='compare') {
    const cap=String(v.cap??'').trim()===''?p:cents(v.cap,true);
    const min=cents(v.min,true), off=cents(v.off);
    if ([cap,min,off].includes(null)) return {error:'請核對上限、門檻與折抵金額，上限留空代表不限。'};
    const x=Math.max(pay(p,a),p-cap), y=p>=min?Math.max(0,p-off):null;
    lines=[['A · 折數券',cash(x)],['B · 滿額券',y===null?'未達門檻':cash(y)]];
    cost=y===null?x:Math.min(x,y);
    label='兩券擇一 · 最低實付';
    if(y===null){
      const difference=Math.max(0,min-off)-x;
      tip='距離 B 券門檻還差 '+cash(min-p)+'。湊到剛好達標再用 B，'+(difference===0?'實付相同。':(difference>0?'反而多付 ':'可少付 ')+cash(Math.abs(difference))+'。');
    } else tip=x===y?'兩張券實付相同，選限制較少的一張。':(x<y?'A':'B')+' 券少付 '+cash(Math.abs(x-y))+'。假設兩券可擇一，不疊加。';
  } else if(m==='bundle') {
    const rule=({one:[2,100],two:[3,200],half:[2,150],six:[2,160]})[v.bundle];
    if(!Array.isArray(rule)) return {error:'請選擇買送方式。'};
    base=p*rule[0];cost=pay(p,rule[1]);
    label=rule[0]+' 件合計';
    lines=[['平均每件',cash(rounded(cost,rule[0]))]];
    tip='假設同價商品，平均付原價的 '+pct(cost,base)+'。不同價時請先確認是否折抵較低價商品。';
  } else if(m==='reward') {
    const points=cents(v.reward,true);
    const cap=String(v.rewardCap??'').trim()===''?p:cents(v.rewardCap,true);
    if(points===null||points>10000||cap===null)return {error:'回饋率限 0 到 100%，剩餘上限可留空。'};
    const amount=Math.min(cap,rounded(p*points,10000));
    cost=p-amount;label='扣除回饋後成本';
    lines=[['結帳仍付',cash(p)],['預估回饋',cash(amount)]];
    tip='按合資格刷卡金額估算。回饋非現折，請再確認登錄、入帳日及剩餘額度。';
  } else return {error:'請選擇計算方式。'};
  const saved=base-cost;
  if (m!=='reward') {
    const fold=cost===0?'免費':cost===base?'原價':'約 '+fmt.format(cost*10/base)+' 折';
    lines.push(['等效折數',fold]);
  }
  return {base,cost,saved,label,value:cash(m==='reverse'?base:cost),tip,lines,
    percent:pct(saved,base),fraction:cost/base};
}
