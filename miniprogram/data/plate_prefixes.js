// miniprogram/data/plate_prefixes.js

// Vehicle plate province codes and region letter options.
// Kept as a shared data table so form pages do not hard-code plate metadata.
const PROVINCES = [
  { code: "京", chs: "北京", cht: "北京", eng: "Beijing" },
  { code: "津", chs: "天津", cht: "天津", eng: "Tianjin" },
  { code: "冀", chs: "河北", cht: "河北", eng: "Hebei" },
  { code: "晋", chs: "山西", cht: "山西", eng: "Shanxi" },
  { code: "蒙", chs: "内蒙古", cht: "內蒙古", eng: "Inner Mongolia" },
  { code: "辽", chs: "辽宁", cht: "遼寧", eng: "Liaoning" },
  { code: "吉", chs: "吉林", cht: "吉林", eng: "Jilin" },
  { code: "黑", chs: "黑龙江", cht: "黑龍江", eng: "Heilongjiang" },
  { code: "沪", chs: "上海", cht: "上海", eng: "Shanghai" },
  { code: "苏", chs: "江苏", cht: "江蘇", eng: "Jiangsu" },
  { code: "浙", chs: "浙江", cht: "浙江", eng: "Zhejiang" },
  { code: "皖", chs: "安徽", cht: "安徽", eng: "Anhui" },
  { code: "闽", chs: "福建", cht: "福建", eng: "Fujian" },
  { code: "赣", chs: "江西", cht: "江西", eng: "Jiangxi" },
  { code: "鲁", chs: "山东", cht: "山東", eng: "Shandong" },
  { code: "豫", chs: "河南", cht: "河南", eng: "Henan" },
  { code: "鄂", chs: "湖北", cht: "湖北", eng: "Hubei" },
  { code: "湘", chs: "湖南", cht: "湖南", eng: "Hunan" },
  { code: "粤", chs: "广东", cht: "廣東", eng: "Guangdong" },
  { code: "桂", chs: "广西", cht: "廣西", eng: "Guangxi" },
  { code: "琼", chs: "海南", cht: "海南", eng: "Hainan" },
  { code: "渝", chs: "重庆", cht: "重慶", eng: "Chongqing" },
  { code: "川", chs: "四川", cht: "四川", eng: "Sichuan" },
  { code: "贵", chs: "贵州", cht: "貴州", eng: "Guizhou" },
  { code: "云", chs: "云南", cht: "雲南", eng: "Yunnan" },
  { code: "藏", chs: "西藏", cht: "西藏", eng: "Tibet" },
  { code: "陕", chs: "陕西", cht: "陝西", eng: "Shaanxi" },
  { code: "甘", chs: "甘肃", cht: "甘肅", eng: "Gansu" },
  { code: "青", chs: "青海", cht: "青海", eng: "Qinghai" },
  { code: "宁", chs: "宁夏", cht: "寧夏", eng: "Ningxia" },
  { code: "新", chs: "新疆", cht: "新疆", eng: "Xinjiang" }
];

// Common vehicle plate letters exclude I and O.
const REGION_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H",
  "J", "K", "L", "M", "N", "P", "Q", "R",
  "S", "T", "U", "V", "W", "X", "Y", "Z"
];

function provinceLabel(p, lang) {
  if (!p) return "";
  if (lang === "chs") return `${p.code}（${p.chs}）`;
  if (lang === "cht") return `${p.code}（${p.cht}）`;
  return `${p.code} (${p.eng})`;
}

module.exports = {
  PROVINCES,
  REGION_LETTERS,
  provinceLabel
};