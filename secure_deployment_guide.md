# JARVIS AI セキュア構成ガイド (Cloudflare Workers Proxy)

この構成では、OpenAI APIキーをクライアント（ブラウザ）に保存せず、Cloudflare Workers経由で安全に呼び出します。

## 1. Cloudflare Workersのデプロイ

1.  [Cloudflare](https://dash.cloudflare.com/)にログインし、「Workers & Pages」を選択します。
2.  「Create application」>「Create Worker」をクリックします。
3.  名前を `jarvis-proxy` 等に設定し、「Deploy」をクリックします。
4.  「Edit code」をクリックし、提供された `worker.js` の内容をすべて貼り付けて「Save and deploy」します。

## 2. APIキーの設定 (重要)

1.  Workerの管理画面で「Settings」>「Variables」タブを開きます。
2.  「Environment Variables」セクションで「Add variable」をクリックします。
3.  **Variable name**: `OPENAI_API_KEY`
4.  **Value**: あなたのOpenAI APIキーを入力します。
5.  「Encrypt」をクリックして保存します。

## 3. フロントエンドの設定

1.  デプロイされたWorkerのURL（例: `https://jarvis-proxy.yourname.workers.dev`）をコピーします。
2.  GitHub Pagesで公開したJARVIS AIを開きます。
3.  設定アイコン（⚙️）をタップし、「Cloudflare Worker Proxy URL」にコピーしたURLを入力します。
4.  「INITIATE SYSTEM」をタップして完了です。

## 4. セキュリティの強化 (推奨)

`worker.js` 内の `Access-Control-Allow-Origin` を `*` からあなたのGitHub PagesのURL（例: `https://yourname.github.io`）に変更することで、自分専用のプロキシとしてより安全に運用できます。

---

### メリット
- **APIキーの隠蔽**: GitHubのソースコードやブラウザのデバッグツールからAPIキーを盗まれるリスクがなくなります。
- **利用制限**: プロキシ側でリクエスト制限やログの確認が可能です。
- **無料枠**: Cloudflare Workersの無料プラン（1日10万リクエストまで）で十分動作します。
