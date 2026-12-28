import { daysSince, STALE_AFTER_DAYS } from './codes.ts';

export const checked = '2026-12-28';
export const bookFrom = '2026-04-01';
export const bookUntil = '2027-03-31';
export const channels = [
  { bank:'玉山',tier:'世界之極卡',rate:16,min:250,cap:60,stay:'2027-06-30' },
  { bank:'玉山',tier:'世界卡',rate:12,min:200,cap:45,stay:'2027-06-30' },
  { bank:'玉山',tier:'其他適用卡',rate:8,min:150,cap:25,stay:'2027-06-30' },
  { bank:'台北富邦',tier:'世界卡',rate:12,min:null,cap:45,stay:'2027-12-31' },
  { bank:'台北富邦',tier:'其他消費型信用卡',rate:8,min:null,cap:25,stay:'2027-12-31' },
] as const;

export function bankState(day:string) {
  if(day<bookFrom || day>bookUntil) return 'ended';
  return day<checked || daysSince(checked,day)>STALE_AFTER_DAYS ? 'review' : 'checked';
}

// 分開處理美元稅前金額和新台幣結帳總額。未公布門檻的卡別不推定為無門檻。
export function compareCards(room:number,stay:string,day:string){
  if(bankState(day)!=='checked' || !Number.isSafeInteger(room) || room<1 || room>100000000 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(stay) || !Number.isFinite(Date.parse(stay)) ||
    new Date(stay).toISOString().slice(0,10)!==stay || stay<day) return null;
  return channels.map(card=>{
    if(stay>card.stay) return {card,reason:'超出入住期',discount:null};
    if(card.min!==null && room<card.min*100) return {card,reason:'未達門檻',discount:null};
    const discount=Math.min(card.cap*100,Math.floor((room*card.rate+50)/100));
    return {card,discount,reason:card.min===null?'門檻另核對':'達到金額門檻'};
  });
}
export function quoteDifference(first:number,second:number){
  if(![first,second].every(x=>Number.isSafeInteger(x)&&x>0&&x<=100000000))return null;
  return {difference:Math.abs(first-second),winner:first===second?'':first<second?'玉山':'台北富邦'};
}
