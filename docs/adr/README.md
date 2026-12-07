# Architecture Decision Records (ADR)

設計・仕様に関する意思決定の記録。決定の背景と理由を後から追えるようにする。

## 運用ルール

- ファイル名: `NNNN-<kebab-case-title>.md`（連番 4 桁）
- ステータス: `提案` → `承認` → 実装後も記録は残す。覆った場合は `却下` / `破棄` に更新し、理由を追記する
- 1 ADR = 1 つの意思決定。実装の詳細ではなく「何を・なぜ決めたか」を書く

## 一覧

| 番号 | タイトル | ステータス |
| ---- | -------- | ---------- |
| [0001](0001-reject-glassmorphism-redesign.md) | グラスモーフィズム全面リデザインの破棄 | 破棄 |
| [0002](0002-fixed-broach-in-max-score-finder.md) | 編成組合計算における固定ブローチの扱い | 承認（現状確認） |
| [0003](0003-shrink-min-two-or-more.md) | 判定縮小条件を「ちょうど2枚」から「2枚以上」へ | 承認 |
| [0004](0004-shared-broach-registration.md) | 共通ブローチ所持登録とスコア計算・編成探索への反映方針 | 承認 |
| [0005](0005-checkbox-filter-ui.md) | 衣装一覧フィルタを select multiple からチップ+折りたたみへ | 承認 |
| [0006](0006-event-share-dense-layout.md) | イベント SNS 共有パネルを高密度レイアウトへ | 承認 |
| [0007](0007-card-compare-page.md) | 衣装比較ページの新設とスキル種別ごとの比較軸 | 承認 |
| [0008](0008-event-detail-card-skill.md) | イベント詳細ページに特効衣装のスキルを表示する | 承認 |
| [0009](0009-song-note-breakdown.md) | 楽曲詳細ページにノーツ内訳を表示する | 承認 |
| [0010](0010-song-broach-score-ranking.md) | 楽曲詳細ページに共通ブローチ スコア寄与 TOP10 を表示する | 承認 |
| [0011](0011-song-detail-two-column.md) | 楽曲詳細の属性比率／ノーツ内訳を PC で横並びにする | 承認 |
| [0012](0012-highscore-event-ur-only.md) | ハイスコアイベントの特効衣装は UR のみ表示する | 承認 |
| [0013](0013-song-note-white-color-split.md) | 楽曲詳細のノーツ内訳で白ノーツ／色ノーツを分離表示する | 承認 |
| [0014](0014-bad-to-perfect-skill-label.md) | スキル種別ラベル「BAD以上をPerfectに変更」を「判定強化(BAD→Perfect)」に統一 | 承認 |
| [0015](0015-card-list-skill-effect.md) | 衣装一覧のリスト表示に最上位レベルのスキル効果文を表示する | 承認 |
| [0016](0016-card-compare-shrink-coverage.md) | 衣装比較 判定縮小タブの比較軸をカバー秒数／カバー率へ変更 | 承認 |
| [0017](0017-card-compare-shrink-attr-reference.md) | 衣装比較 判定縮小タブに属性値由来スコアを参考表示 | 承認 |
| [0018](0018-card-compare-scoreup-max-overlay.md) | 衣装比較 スコアアップタブに最大値を重ね、期待/最大ソートを追加 | 承認 |
| [0019](0019-home-page-dashboard-redesign.md) | トップページをダッシュボード型へフルリデザイン | 承認 |
| [0020](0020-abolish-dark-mode.md) | ダークモードの廃止（段階的） | 承認 |
| [0021](0021-event-songs-pinned-select.md) | 楽曲許可リストを「イベント対象楽曲」のピン留めに転換 | 承認 |
| [0022](0022-collection-dashboard.md) | 所持コレクションダッシュボードの追加 | 承認 |
| [0023](0023-score-deck-share-image.md) | スコア計算の編成・スコアを画像で共有 | 承認 |
| [0024](0024-card-compare-distribution.md) | 衣装比較 詳細パネルにスコア分布（二項分布）を追加 | 承認 |
| [0025](0025-deck-skill-distribution.md) | スコア計算画面に各衣装のスキル上乗せ分布チャートを追加 | 承認 |
| [0026](0026-card-compare-event-bonus-select.md) | 衣装比較のイベント特効反映をハイスコアイベント選択式へ変更 | 承認 |
| [0027](0027-card-compare-shrink-attribute-tiebreak.md) | 衣装比較 判定縮小タブの属性値タイブレーク化とカバー率用語統一 | 承認 |
| [0028](0028-card-compare-shrink-attribute-sort-dualbar.md) | 衣装比較 判定縮小タブに属性値由来スコア順ソートを追加しデュアルバー化 | 承認 |
| [0029](0029-max-finder-event-select.md) | 編成組合計算で過去のハイスコアイベントを選択可能にする | 承認 |
| [0030](0030-upgrade-astro7-svelte9.md) | astro 7 / @astrojs/svelte 9 へのメジャーアップグレードと CSS 圧縮の Vite 一本化 | 承認 |
| [0031](0031-seo-structured-data.md) | SEO メタデータ／構造化データの強化 | 承認 |
| [0032](0032-unit-test-coverage-gate.md) | 単体テストカバレッジ 95% ゲートを CI に導入 | 承認 |
| [0033](0033-webp-image-format.md) | コンテンツ画像を PNG から WebP へ全面移行 | 承認 |
| [0034](0034-llms-txt.md) | llms.txt の追加 | 承認 |
| [0035](0035-card-compare-broach-condition-notes.md) | 衣装比較で全属性編成ブローチを加算し条件付きブローチの前提を注記する | 承認 |
| [0036](0036-expected-score-rate-weighting.md) | 期待値スコアの縮小 rate 加重化と発動回数分母の実挙動統一 | 承認 |
| [0037](0037-parse-skill-input-hygiene.md) | 判定ガード・判定拡大スコアダウンのスコア計算除外と発動率クランプ | 承認 |
| [0038](0038-replace-rng-sfc32.md) | MC シミュレーションの乱数生成器を sfc32 へ差し替え | 承認 |
| [0039](0039-shared-broach-capacity-single-source.md) | 共有ブローチ容量ルールの単一ソース化と CardDetailTable の engine 出力化 | 承認 |
| [0040](0040-spreadsheet-v107-reference-policy.md) | スコア計算検証は ota-life v1.0.7 スプレッドシートを正とする(縮小開始位置を除く) | 承認 |
| [0041](0041-spreadsheet-alignment-fixes.md) | スプレッドシート v1.0.7 準拠のスコア計算修正(B1〜B13) | 承認 |
| [0043](0043-score-calc-spec-page-full-redesign.md) | スコア計算 仕様解説ページをパイプライン全体解説へ全面リデザイン | 承認 |
| [0044](0044-spec-shrink-strategy-visual.md) | 仕様解説ページ §4 に期待カバー率の明示と縮小 vs スコアアップ戦略比較を追加 | 承認 |
| [0045](0045-introduce-oxlint.md) | oxlint を唯一のリンターとして導入(pedantic の主観ルールは off・CI/プレコミットで強制) | 承認 |
| [0046](0046-apple-design-redesign.md) | apple-design 原則に基づくサイト全体リデザイン(マテリアル3層・chrome限定半透明・CJKタイポ・依存ゼロモーション) | 承認 |
| [0047](0047-character-color-identity.md) | キャラクターカラーを軸としたビジュアルアイデンティティ(16色チャンネル分離・indigo全廃・Barlow Semi Condensed) | 承認 |
| [0048](0048-baseline-ui-compliance.md) | Baseline UI 規約への準拠(z-index スケール・セーフエリア・ネイティブダイアログ全廃) | 承認 |
| [0049](0049-point-calc-tool.md) | ポイント芸計算ツールを式ベースの自動ソルバーとして実装する | 承認 |
| [0050](0050-point-calc-bonus-count-input.md) | ポイント芸計算ツールの特効入力を「上昇率 × 使える枚数」にする | 承認 |
| [0051](0051-tag-creation-via-github-api.md) | 自動採番タグの作成を git push から GitHub API 経由へ変更する | 承認 |
| [0052](0052-adopt-git-flow.md) | GitHub Flow から簡易 Git Flow へ移行する(develop 統合・main は常にリリース済み) | 承認 |
| [0053](0053-archive-stale-documents.md) | 陳腐化した要件定義書・旧スプレッドシート仕様を docs/archive/ へ隔離する | 承認 |
| [0054](0054-gsap-home-motion.md) | トップページに限り GSAP を導入する(ADR 0046 §4 の部分的上書き) | 承認 |
| [0055](0055-e2e-hydration-fixture.md) | E2E のハイドレート待ちを Playwright フィクスチャへ集約する | 承認 |
| [0056](0056-worker-pool-sizing.md) | Web Worker プール数は現状維持とする(調査の結果) | 承認（現状確認） |
| [0057](0057-focus-indexable-pages.md) | インデックス対象を独自性のあるページへ絞る | 承認 |
| [0058](0058-tool-page-static-guide.md) | ツールページに静的な解説セクションを置く | 承認 |
| [0059](0059-auto-tag-on-main-push.md) | main への push でリリースタグを自動採番する | 承認 |
| [0060](0060-sync-back-merge-on-cron-merge.md) | cron の自動取り込みでも main → develop の back-merge を起動する | 承認 |
| [0061](0061-dependabot-target-main.md) | Dependabot の依存更新を main 直行にする | 承認 |
| [0062](0062-open-ended-event-is-live.md) | 終了日が未入力のイベントを実施中として扱う(期間判定を eventPeriod.ts に集約) | 承認 |
| [0063](0063-crawl-reachability.md) | クローラーの到達性を確保する(フッターのリンク集・lastmod・IndexNow) | 承認 |
| [0066](0066-gitmoji-commit-convention.md) | コミットメッセージを gitmoji に統一する(type/scope 廃止・commit-msg フックで検証) | 承認 |
| [0067](0067-drop-beta-suffix.md) | サイト名から (β) を外す(PWA name / llms.txt / README も追随・SW_VERSION を上げる) | 承認 |
| [0068](0068-dedupe-same-song.md) | 同一カテゴリ内の同名曲を 1 行に畳む(EXPERT+ 優先・filterValidSongs へ集約) | 承認 |
| [0069](0069-ponytail-audit-cleanup.md) | over-engineering 監査に基づく削減(カバレッジゲートと GSAP は現状維持・cron 直 push は却下) | 承認 |
| [0070](0070-hold-typescript-major.md) | TypeScript のメジャー更新を上流の対応まで保留する(Astro の peer 依存が ^5 \|\| ^6 のみ) | 承認 |
| [0071](0071-user-facing-wording-single-source.md) | ユーザー可視テキストの表記を CLAUDE.md の表で一元管理する(ToolGuide の共通化と用語集の追加は見送り) | 承認 |
| [0072](0072-assume-same-group-broach.md) | グループ限定の固有ブローチを衣装比較・編成組合計算では発動扱いで加算する(注意書きを画面と解説に併記) | 承認 |
| [0073](0073-compare-chart-and-tier-palette.md) | 衣装比較の棒グラフと特効バッジの配色を見直す(土台を薄グレーへ・金銀銅を色相と塗りの重さで段階付け) | 承認 |
| [0074](0074-card-compare-share-page.md) | 衣装比較の結果を画像で共有するページを追加する(イベント配下ではなく /card-compare/share/・既存チャートに compact を追加) | 承認 |
| [0075](0075-external-fetch-retry-policy.md) | cron ワークフローの外部フェッチにリトライを組み込む(curl --retry と util.mjs の fetchRetry・連絡先入り User-Agent) | 承認 |
| [0076](0076-song-fetch-cron-every-6-hours.md) | 楽曲画像の取り込み cron を 6 時間おきに減らす(Miraheze が GitHub Actions の IP 帯を 403 で弾くため・ボット認証や手動運用は見送り) | 破棄 |
| [0077](0077-score-calc-event-select.md) | スコア計算で対象イベントを選んで特効を反映する(ハイスコアイベントのみ・切替時は配置済みスロットの段階を上書き・保存先は既存のスコア計算状態) | 承認 |
| [0078](0078-card-compare-exclude-timer-shrink.md) | 衣装比較で判定縮小（タイマー）を比較対象外にする(発動回数が極端に少なく Perfect / コンボ型と比較にならないため・どのタブにも出さない) | 承認 |
| [0079](0079-max-finder-character-filter.md) | 編成組合計算で算出対象キャラクターを絞り込めるようにする(衣装一覧と同じグループ一括選択チップ・フレンド枠も対象・選択は保存しない) | 承認 |
| [0080](0080-max-finder-center-attribute-dedup.md) | 編成組合計算でセンターの属性が同じ編成を 1 回だけ評価する(同じ 6 枚はセンター属性ごとに 1 回・センター/フレンドの入替対称はラビットノートと共通ブローチ割当がないときだけ・非対称時は順序付きで全列挙) | 承認 |
| [0081](0081-event-songs-per-event.md) | イベント対象楽曲をイベント単位で管理し、イベント詳細に表示する | 承認 |
| [0082](0082-event-bonus-panel-collapsible.md) | イベント詳細の特効パネルを折りたたみ可能にする | 承認 |
| [0083](0083-event-share-image-pagination.md) | イベント SNS 共有画像を 1 枚 16 着（横 8 × 縦 2）に分割する | 承認 |
| [0084](0084-event-songs-share-page.md) | イベント対象楽曲の SNS 共有ページを追加する | 承認 |
| [0085](0085-owned-card-skill-levels.md) | 所持衣装のスキル Lv を 1 枚ごとに保存し、スコア計算・編成組合計算に反映する | 承認 |
| [0086](0086-share-image-format-selection.md) | 共有画像の保存形式を PNG / JPG / WebP から選べるようにする | 承認 |
| [0087](0087-score-engine-perf-js-first.md) | 計算速度の改善は Rust/wasm ではなく JS 側のアルゴリズム改善と Worker 分散で行う | 承認 |
| [0088](0088-song-image-local-fetch-script.md) | 楽曲画像の取り込みを cron が失敗するあいだはローカルスクリプトで手動実行する | 承認 |
| [0089](0089-event-songs-share-two-per-image.md) | イベント対象楽曲の共有画像を 1 枚 2 曲に分割する | 承認 |
| [0090](0090-event-card-compare-share-page.md) | 衣装比較の共有ページをイベント配下 (/events/{id}/share/card-compare/) へ移し、対象楽曲ぶんを一括で画像化する | 承認 |
| [0091](0091-anniversary-member-bronze-tier.md) | グループ記念日イベントの `special3_member` に挙がるメンバー衣装を金銀でなければ銅特効として扱う | 承認 |
| [0092](0092-remove-song-fetch-workflow.md) | 楽曲画像の cron ワークフロー `fetch-new-songs.yml` を削除し、ローカルスクリプトによる手動取り込みに一本化する | 承認 |
| [0093](0093-card-compare-share-dense-layout.md) | 衣装比較の共有画像を SNS の縮小表示向けに詰める（ヘッダー 1 行・ジャケット付き曲行・棒を列幅いっぱい・シリーズ名を追加） | 承認 |
| [0094](0094-image-alt-catalog-generation.md) | 画像 alt を「識別情報 + ビジュアル描写」のカタログとして sub-agent で生成し、アプリへの結線は別タスクとする | 承認 |
| [0095](0095-fav-songs-share-tool.md) | グループ別の好きな曲3選を画像化・SNS共有するツールを追加する | 承認 |
