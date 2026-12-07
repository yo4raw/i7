import { test, expect } from './helpers/fixtures';

test.describe('好きな曲3選ページ (/fav-songs/)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/fav-songs/');
  });

  test('初期状態で主要5枠が表示され、未選曲ではプレビュー案内が表示される', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: '好きな曲3選' })).toBeVisible();
    for (const g of ['IDOLiSH7', 'TRIGGER', 'Re:vale', 'ŹOOĻ', 'MEZZO"']) {
      await expect(page.getByTestId(`fav-group-editor-${g}`)).toBeVisible();
    }
    await expect(page.getByTestId('fav-group-editor-ソロ')).toHaveCount(0);
    await expect(page.getByTestId('fav-group-editor-その他')).toHaveCount(0);
    await expect(page.getByTestId('fav-empty-preview')).toBeVisible();
  });

  test('楽曲選択・コメント・作成者名・順位切替・リロード復元・リセットが一通り動作する', async ({ page }) => {
    // 1. MEZZO" で CD 曲『雨』を検索して選択
    await page.getByTestId('fav-slot-pick-MEZZO"-0').click();
    const modal = page.getByTestId('song-picker-modal');
    await expect(modal).toBeVisible();
    await page.getByTestId('song-picker-search').fill('雨');
    await modal.getByRole('button', { name: /雨/ }).first().click();
    await expect(modal).toHaveCount(0);

    // 1 曲選ぶと共有プレビューパネルと X 投稿リンクが現れ、0 曲の他枠は省略される
    const sharePanel = page.getByTestId('fav-songs-share-panel');
    await expect(sharePanel).toBeVisible();
    await expect(sharePanel.getByTestId('fav-songs-share-row')).toHaveCount(1);
    await expect(sharePanel).toContainText('雨');

    // 2. 作成者名・コメント・順位バッジの反映
    await page.getByTestId('fav-creator-name').fill('紡');
    await expect(page.getByTestId('fav-songs-share-heading')).toHaveText('紡の好きな曲3選');

    await page.getByTestId('fav-slot-comment-MEZZO"-0').fill('イントロから泣ける名曲');
    await expect(sharePanel.getByTestId('fav-songs-share-comment')).toHaveText('イントロから泣ける名曲');

    await expect(sharePanel.getByTestId('fav-songs-rank-badge')).toHaveCount(0);
    await page.getByTestId('fav-mode-ranked').click();
    await expect(sharePanel.getByTestId('fav-songs-rank-badge')).toHaveText('1位');

    // X intent リンクにハッシュタグと固定 URL が含まれる
    const intentHref = await page.getByTestId('fav-open-x-intent').getAttribute('href');
    expect(intentHref).toBeTruthy();
    const decoded = decodeURIComponent(intentHref!.replace('https://x.com/intent/post?text=', ''));
    expect(decoded).toContain('#アイナナ好きな曲3選');
    expect(decoded).toContain('/fav-songs/');

    // 3. 「その他」枠を ON にしてユニット曲『Fly away!』も選べること
    await page.getByTestId('fav-group-chip-その他').click();
    await page.getByTestId('fav-slot-pick-その他-0').click();
    await page.getByTestId('song-picker-search').fill('Fly away');
    await page.getByTestId('song-picker-modal').getByRole('button', { name: /Fly away!/ }).first().click();
    await expect(sharePanel.getByTestId('fav-songs-share-row')).toHaveCount(2);
    await expect(sharePanel).toContainText('和泉一織・七瀬陸');

    // 4. リロード後も localStorage から復元される
    await page.reload();
    await expect(page.getByTestId('fav-songs-share-heading')).toHaveText('紡の好きな曲3選');
    await expect(page.getByTestId('fav-songs-share-panel').getByTestId('fav-songs-share-row')).toHaveCount(2);

    // 5. 全リセット確認ダイアログから初期状態へ戻る
    await page.getByTestId('fav-reset-all').click();
    const confirmModal = page.getByTestId('modal-dialog');
    await expect(confirmModal).toBeVisible();
    await confirmModal.getByRole('button', { name: 'リセットする' }).click();
    await expect(page.getByTestId('fav-empty-preview')).toBeVisible();
  });
});
