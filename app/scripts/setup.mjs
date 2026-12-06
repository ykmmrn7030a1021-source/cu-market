// 初期設定：データの置き場所とアプリの識別名を書き換えます
//   npm run setup -- <GitHubユーザー名> [リポジトリ名] [識別名]
//   例) npm run setup -- nobayashi cu-market jp.co.example.cumarket
import { readFile, writeFile } from 'node:fs/promises';

const [user, repo = 'cu-market', appId] = process.argv.slice(2);
if (!user || !/^[A-Za-z0-9-]+$/.test(user) || !/^[A-Za-z0-9._-]+$/.test(repo)) {
  console.error('使い方: npm run setup -- <GitHubユーザー名> [リポジトリ名] [識別名]');
  process.exit(1);
}
if (appId && !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(appId)) {
  console.error('識別名は英小文字・数字とピリオドで、例のように jp.co.example.cumarket の形にしてください');
  process.exit(1);
}

const url = `https://raw.githubusercontent.com/${user}/${repo}/main/data/cu.json`;
const URL_RE = /https:\/\/raw\.githubusercontent\.com\/[^"']+\/data\/cu\.json/;

async function edit(file, fn) {
  const path = new URL(`../${file}`, import.meta.url);
  const before = await readFile(path, 'utf8');
  const after = fn(before);
  await writeFile(path, after, 'utf8');
  console.log(`${before === after ? '変更なし' : '書き換え'}: ${file}`);
}

await edit('src/config.ts', (s) => s.replace(URL_RE, url));
await edit('targets/widget/Config.swift', (s) => s.replace(URL_RE, url));
await edit('../scriptable/銅相場ウィジェット.js', (s) => s.replace(URL_RE, url));
if (appId) {
  await edit('app.json', (s) => {
    const j = JSON.parse(s);
    j.expo.ios.bundleIdentifier = appId;
    j.expo.android.package = appId;
    return JSON.stringify(j, null, 2) + '\n';
  });
}
console.log(`\nデータの置き場所: ${url}`);
