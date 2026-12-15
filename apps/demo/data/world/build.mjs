/**
 * 見本「世界の国の統計」（`world.html`）のデータを作る。
 *
 *     node apps/demo/data/world/build.mjs <ne_110m_admin_0_countries.geojson のパス>
 *
 * - 国の形：Natural Earth 1:110m Admin 0 – Countries（パブリックドメイン）
 *   https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
 * - 数：世界銀行 World Development Indicators（CC BY 4.0）を API から取る
 *
 * **数は手で直さない。**取ったものをそのまま書く。無い国・無い年は書かない（0 で埋めない）。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const POPULATION_YEAR = 2023;
const CO2_FROM = 1990;
const CO2_TO = 2023;

const INDICATORS = {
  female: "SP.POP.TOTL.FE.IN",
  male: "SP.POP.TOTL.MA.IN",
  co2: "EN.GHG.CO2.MT.CE.AR5",
};

/**
 * @param {string} indicator
 * @param {string} date
 * @returns {Promise<Map<string, Map<number, number>>>} 国（ISO3）→ 年 → 値
 */
async function fetchIndicator(indicator, date) {
  const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=20000&date=${date}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${indicator}: ${response.status} ${response.statusText}`);
  const [meta, rows] = await response.json();
  if (!Array.isArray(rows)) throw new Error(`${indicator}: 読めない返事 ${JSON.stringify(meta)}`);
  /** @type {Map<string, Map<number, number>>} */
  const byCountry = new Map();
  for (const row of rows) {
    if (typeof row.value !== "number" || typeof row.countryiso3code !== "string" || row.countryiso3code === "") continue;
    const years = byCountry.get(row.countryiso3code) ?? new Map();
    years.set(Number(row.date), row.value);
    byCountry.set(row.countryiso3code, years);
  }
  return byCountry;
}

/**
 * 座標を小数 2 桁（約 1 km）に丸める。1:110m の形にはそれより細かい精度が無い。
 * @param {any} coordinates
 * @returns {any}
 */
function round(coordinates) {
  if (typeof coordinates[0] === "number") return coordinates.map((/** @type {number} */ n) => Math.round(n * 100) / 100);
  return coordinates.map(round);
}

async function main() {
  const source = process.argv[2];
  if (!source) throw new Error("Natural Earth の GeoJSON のパスを渡してください");
  const countries = JSON.parse(readFileSync(source, "utf8"));

  const [female, male, co2] = await Promise.all([
    fetchIndicator(INDICATORS.female, String(POPULATION_YEAR)),
    fetchIndicator(INDICATORS.male, String(POPULATION_YEAR)),
    fetchIndicator(INDICATORS.co2, `${CO2_FROM}:${CO2_TO}`),
  ]);

  let matched = 0;
  const features = countries.features.map((/** @type {any} */ feature) => {
    const p = feature.properties;
    // **ISO_A3 は -99 の国がある**（フランス・ノルウェー）。EH のほうが埋まっている
    const iso3 = p.ISO_A3_EH !== "-99" ? p.ISO_A3_EH : p.ADM0_A3;
    /** @type {Record<string, unknown>} */
    const properties = { iso3, name: p.NAME_JA ?? p.NAME, LABEL_X: p.LABEL_X, LABEL_Y: p.LABEL_Y };
    const f = female.get(iso3)?.get(POPULATION_YEAR);
    const m = male.get(iso3)?.get(POPULATION_YEAR);
    if (f !== undefined) properties.female = Math.round(f);
    if (m !== undefined) properties.male = Math.round(m);
    for (let year = CO2_FROM; year <= CO2_TO; year += 1) {
      const value = co2.get(iso3)?.get(year);
      if (value !== undefined) properties[`co2_${year}`] = Math.round(value * 100) / 100;
    }
    if (f !== undefined || co2.has(iso3)) matched += 1;
    return { type: "Feature", properties, geometry: { type: feature.geometry.type, coordinates: round(feature.geometry.coordinates) } };
  });

  const out = join(here, "countries.geojson");
  writeFileSync(out, `${JSON.stringify({ type: "FeatureCollection", features })}\n`);
  console.log(`書きました: ${out}（${features.length} か国・数の付いた国 ${matched}）`);
}

await main();
