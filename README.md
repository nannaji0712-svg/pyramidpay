# PyramidPay — デプロイ手順

## 必要なもの
- [Node.js](https://nodejs.org/) (v18以上)
- [GitHubアカウント](https://github.com)（無料）
- [Vercelアカウント](https://vercel.com)（無料、GitHubでサインイン可）

---

## ① ローカルで動作確認（任意）

```bash
# このフォルダに移動
cd pyramidpay

# パッケージをインストール
npm install

# 開発サーバー起動
npm run dev
```

ブラウザで `http://localhost:3000` を開くと動作確認できます。

---

## ② GitHubにアップロード

1. [github.com/new](https://github.com/new) で新しいリポジトリを作成
   - Repository name: `pyramidpay`
   - Public / Private どちらでもOK

2. ターミナルで以下を実行（`your-username` を自分のGitHubユーザー名に変える）:

```bash
cd pyramidpay
git init
git add .
git commit -m "initial commit"
git branch -M main
git remote add origin https://github.com/your-username/pyramidpay.git
git push -u origin main
```

---

## ③ Vercelにデプロイ

1. [vercel.com](https://vercel.com) にアクセスし、GitHubでサインイン
2. 「Add New Project」をクリック
3. 先ほど作った `pyramidpay` リポジトリを選択して「Import」
4. 設定はデフォルトのままで「Deploy」をクリック
5. 1〜2分でデプロイ完了 → `https://pyramidpay-xxx.vercel.app` のようなURLが発行されます

---

## データの保存について

現在のバージョンは **localStorage（ブラウザ内保存）** を使用しています。
- データは各自のブラウザに保存されます
- 同じブラウザ・同じURLであれば次回アクセス時もデータが残ります
- **異なるデバイス・ブラウザ間での共有はできません**

将来的に複数人でデータを共有したい場合は、Firebase や Supabase との連携が必要です。

---

## フォルダ構成

```
pyramidpay/
├── app/
│   ├── layout.js   # HTMLのルートレイアウト
│   ├── page.js     # トップページ（App.jsを呼び出す）
│   └── App.js      # メインアプリ（全ロジック・UI）
├── next.config.js
├── package.json
└── README.md
```
