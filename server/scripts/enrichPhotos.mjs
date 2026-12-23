import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../data/players.seed.json');

const NAME_ALIASES = {
  'KL Rahul': 'K. L. Rahul',
  'Mitch Santner': 'Mitchell Santner',
  'Mohammad Shami': 'Mohammed Shami',
  'Thangarasu Natarajan': 'T. Natarajan',
  'Vaibhav Sooryavanshi': 'Vaibhav Suryavanshi',
  'Allah Mohammad Ghazanfar': 'Allah Ghazanfar',
  'Varun Chakaravarthy': 'Varun Chakravarthy',
  'Prashant Veer': 'Prashant Veer',
  'Abishek Porel': 'Abishek Porel'
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchSportsDB(rawName) {
  const namesToTry = [rawName];
  if (NAME_ALIASES[rawName]) namesToTry.push(NAME_ALIASES[rawName]);

  for (const q of namesToTry) {
    try {
      const res = await fetch(
        `https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(q)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.startsWith('{')) continue;
      const data = JSON.parse(text);
      const list = data?.player || [];
      for (const pl of list) {
        if (pl.strSport === 'Cricket') {
          const img = pl.strCutout || pl.strThumb || pl.strRender;
          if (img) {
            return {
              imageUrl: img,
              nationality: pl.strNationality || undefined
            };
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return {};
}

async function searchWikipediaSummary(rawName) {
  const queryName = NAME_ALIASES[rawName] || rawName;
  try {
    const slug = encodeURIComponent(queryName.replace(/\s+/g, '_'));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: { 'User-Agent': 'IPLAuctionArena/1.0 (https://github.com)' },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return {};
    const text = await res.text();
    if (!text.startsWith('{')) return {};
    const data = JSON.parse(text);
    const desc = (data.description || '').toLowerCase();
    if (!desc.includes('cricket')) return {};

    let nationality;
    if (desc.includes('indian')) nationality = 'India';
    else if (desc.includes('australian')) nationality = 'Australia';
    else if (desc.includes('english')) nationality = 'England';
    else if (desc.includes('south african')) nationality = 'South Africa';
    else if (desc.includes('new zealand')) nationality = 'New Zealand';
    else if (desc.includes('west indian') || desc.includes('barbadian') || desc.includes('jamaican') || desc.includes('trinidadian')) nationality = 'West Indies';
    else if (desc.includes('afghan')) nationality = 'Afghanistan';
    else if (desc.includes('sri lankan')) nationality = 'Sri Lanka';
    else if (desc.includes('bangladeshi')) nationality = 'Bangladesh';
    else if (desc.includes('zimbabwean')) nationality = 'Zimbabwe';
    else if (desc.includes('irish')) nationality = 'Ireland';

    return {
      nationality,
      imageUrl: data.thumbnail?.source || null
    };
  } catch {
    return {};
  }
}

async function main() {
  const raw = await fs.readFile(SEED_PATH, 'utf-8');
  const seed = JSON.parse(raw);

  const missing = [];
  let alreadyHave = 0;
  for (const s of seed.sets) {
    for (const p of s.players) {
      if (p.imageUrl) alreadyHave++;
      else missing.push(p);
    }
  }

  console.log(`Already have ${alreadyHave} photos. Searching TheSportsDB + Wikipedia for ${missing.length} remaining players...`);

  let addedSportsDB = 0;
  let addedWiki = 0;

  // Polite batches of 4 with 250ms delay to respect rate limits
  const BATCH_SIZE = 4;
  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    const batch = missing.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (p) => {
        const sdb = await searchSportsDB(p.name);
        if (sdb.nationality && p.isOverseas && p.nationality === 'Overseas') {
          p.nationality = sdb.nationality;
        }
        if (sdb.imageUrl) {
          p.imageUrl = sdb.imageUrl;
          addedSportsDB++;
          return;
        }

        const wiki = await searchWikipediaSummary(p.name);
        if (wiki.nationality && p.isOverseas && p.nationality === 'Overseas') {
          p.nationality = wiki.nationality;
        }
        if (wiki.imageUrl) {
          p.imageUrl = wiki.imageUrl;
          addedWiki++;
        }
      })
    );
    process.stdout.write(
      `\rChecked ${Math.min(i + BATCH_SIZE, missing.length)}/${missing.length} (+SportsDB: ${addedSportsDB}, +Wiki: ${addedWiki})`
    );
    await sleep(250);
  }
  console.log('');

  await fs.writeFile(SEED_PATH, JSON.stringify(seed, null, 2), 'utf-8');
  console.log(`Done! Total photos now: ${alreadyHave + addedSportsDB + addedWiki}/310.`);
}

main();
