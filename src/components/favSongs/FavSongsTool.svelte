<script lang="ts">
  import { onMount } from 'svelte';
  import { characterColor } from '../../lib/constants';
  import {
    buildSharePostText,
    buildXIntentUrl,
    canClipboardWriteImage,
    canWebShareFiles,
    dataUrlToBlob,
  } from '../../lib/favSongs/share';
  import {
    buildActiveRows,
    buildCatalogMap,
    catalogSongImageUrl,
    countTotalSelected,
    createDefaultState,
    formatDownloadBasename,
    formatSheetHeading,
    loadFavSongsState,
    pickSongInSlot,
    saveFavSongsState,
    setSlotComment,
    swapSlots,
    toggleGroupEnabled,
  } from '../../lib/favSongs/state';
  import {
    FAV_SONG_GROUPS,
    GROUP_SPINE_MEMBERS,
    MAX_COMMENT_LENGTH,
    MAX_CREATOR_NAME_LENGTH,
    SHOW_ARTIST_IN_GROUPS,
    type CatalogSong,
    type FavSongGroup,
    type FavSongsState,
  } from '../../lib/favSongs/types';
  import {
    SHARE_IMAGE_FORMATS,
    downloadDataUrl,
    loadShareImageFormat,
    renderShareImage,
    saveShareImageFormat,
    type ShareImageFormat,
  } from '../../lib/shareImage';
  import InlineAlert from '../ui/InlineAlert.svelte';
  import ModalDialog from '../ui/ModalDialog.svelte';
  import FavSongsSharePanel from './FavSongsSharePanel.svelte';
  import SongPickerModal from './SongPickerModal.svelte';

  type Props = {
    catalog: readonly CatalogSong[];
    sharePageUrl: string;
  };

  let { catalog, sharePageUrl }: Props = $props();

  const PANEL_ID = 'fav-songs-share-panel';
  const catalogById = $derived(buildCatalogMap(catalog));

  let state = $state<FavSongsState>(createDefaultState());
  let hydrated = $state(false);
  let format = $state<ShareImageFormat>('png');
  let webShareSupported = $state(false);
  let clipboardSupported = $state(false);

  let busyAction = $state<'download' | 'copy' | 'share' | null>(null);
  let errorMessage = $state<string | null>(null);
  let statusMessage = $state<string | null>(null);
  let statusTimer: ReturnType<typeof setTimeout> | undefined;

  // oxlint-disable-next-line no-unassigned-vars -- Svelte bind:this 代入を静的解析できず誤検知
  let pickerModal: SongPickerModal | undefined;
  // oxlint-disable-next-line no-unassigned-vars -- 同上
  let confirmDialog: ModalDialog | undefined;

  onMount(() => {
    state = loadFavSongsState();
    format = loadShareImageFormat();
    webShareSupported = canWebShareFiles(navigator);
    clipboardSupported = canClipboardWriteImage(
      navigator,
      (window as unknown as { ClipboardItem?: unknown }).ClipboardItem,
    );
    hydrated = true;
    return () => {
      if (statusTimer) clearTimeout(statusTimer);
    };
  });

  function updateState(next: FavSongsState) {
    state = next;
    if (hydrated) saveFavSongsState(next);
  }

  function showStatus(msg: string) {
    statusMessage = msg;
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusMessage = null;
    }, 3500);
  }

  const activeRows = $derived(buildActiveRows(state, catalogById));
  const totalSelected = $derived(countTotalSelected(state, catalogById));
  const heading = $derived(formatSheetHeading(state.creatorName));
  const postText = $derived(buildSharePostText(state.creatorName, sharePageUrl));
  const xIntentUrl = $derived(buildXIntentUrl(postText));

  function countGroupSelected(group: FavSongGroup): number {
    return state.slotsByGroup[group].filter((s) => s.songId && catalogById.has(s.songId)).length;
  }

  function slotLabel(idx: number): string {
    return state.ranked ? `${idx + 1}位` : `${idx + 1}曲目`;
  }

  function openPicker(group: FavSongGroup, slotIndex: number) {
    const tuple = state.slotsByGroup[group];
    const currentId = tuple[slotIndex]?.songId ?? null;
    const disabledIds = tuple
      .filter((_, idx) => idx !== slotIndex)
      .map((s) => s.songId)
      .filter((id): id is string => id !== null);
    void pickerModal?.open({
      group,
      slotIndex,
      label: slotLabel(slotIndex),
      currentId,
      disabledIds,
    });
  }

  function onCreatorNameInput(e: Event) {
    const val = (e.currentTarget as HTMLInputElement).value.slice(0, MAX_CREATOR_NAME_LENGTH);
    updateState({ ...state, creatorName: val });
  }

  function onRankedChange(ranked: boolean) {
    updateState({ ...state, ranked });
  }

  function onToggleGroup(group: FavSongGroup) {
    updateState(toggleGroupEnabled(state, group));
  }

  function onPickSong(group: FavSongGroup, slotIndex: number, songId: string) {
    updateState(pickSongInSlot(state, group, slotIndex, songId));
  }

  function onClearSlot(group: FavSongGroup, slotIndex: number) {
    updateState(pickSongInSlot(state, group, slotIndex, null));
  }

  function onCommentInput(group: FavSongGroup, slotIndex: number, e: Event) {
    const val = (e.currentTarget as HTMLInputElement).value;
    updateState(setSlotComment(state, group, slotIndex, val));
  }

  function onSwap(group: FavSongGroup, fromIdx: number, toIdx: number) {
    updateState(swapSlots(state, group, fromIdx, toIdx));
  }

  async function onResetAll() {
    const ok = await confirmDialog?.confirm({
      title: '選択内容をすべてリセットしますか？',
      message: '選んだ楽曲・コメント・作成者名・グループ枠の設定を初期状態に戻します。',
      confirmLabel: 'リセットする',
      danger: true,
    });
    if (!ok) return;
    updateState(createDefaultState());
    showStatus('初期状態にリセットしました');
  }

  function onFormatChange(e: Event) {
    format = (e.currentTarget as HTMLSelectElement).value as ShareImageFormat;
    saveShareImageFormat(format);
  }

  function getSharePanelNode(): HTMLElement {
    const node = document.querySelector<HTMLElement>(`#${PANEL_ID}`);
    if (!node) throw new Error('画像化対象のパネルが見つかりません');
    return node;
  }

  async function handleDownload() {
    if (busyAction || totalSelected === 0) return;
    busyAction = 'download';
    errorMessage = null;
    try {
      const dataUrl = await renderShareImage(getSharePanelNode(), format);
      downloadDataUrl(dataUrl, formatDownloadBasename(state.creatorName), format);
      showStatus('画像を保存しました');
    } catch (e) {
      console.error(e);
      errorMessage = '画像の生成に失敗しました。時間をおいて再度お試しください。';
    } finally {
      busyAction = null;
    }
  }

  async function handleCopyImage() {
    if (busyAction || totalSelected === 0) return;
    busyAction = 'copy';
    errorMessage = null;
    try {
      const dataUrl = await renderShareImage(getSharePanelNode(), 'png');
      const blob = dataUrlToBlob(dataUrl);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showStatus('画像をコピーしました。Xの投稿欄にそのまま貼り付けできます');
    } catch (e) {
      console.error(e);
      errorMessage = 'クリップボードへのコピーに失敗しました。「画像をダウンロード」をお試しください。';
    } finally {
      busyAction = null;
    }
  }

  async function handleWebShare() {
    if (busyAction || totalSelected === 0) return;
    busyAction = 'share';
    errorMessage = null;
    try {
      const dataUrl = await renderShareImage(getSharePanelNode(), format);
      const blob = dataUrlToBlob(dataUrl);
      const mime = SHARE_IMAGE_FORMATS.find((f) => f.value === format)?.type ?? 'image/png';
      const filename = `${formatDownloadBasename(state.creatorName)}.${format}`;
      const file = new File([blob], filename, { type: mime });
      await navigator.share({
        files: [file],
        text: postText,
      });
    } catch (e) {
      // ユーザーが共有シートをキャンセルした場合はエラー表示しない
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.error(e);
      errorMessage = '共有の起動に失敗しました。「画像をダウンロード」から手動で添付してください。';
    } finally {
      busyAction = null;
    }
  }
</script>

<!-- 基本設定パネル -->
<section class="surface-card p-4 sm:p-5 mb-6" aria-label="シート設定">
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
    <div>
      <label for="fav-creator-name" class="block text-xs font-semibold text-gray-600 mb-1">
        作成者名（任意・最大{MAX_CREATOR_NAME_LENGTH}文字）
      </label>
      <input
        id="fav-creator-name"
        data-testid="fav-creator-name"
        type="text"
        maxlength={MAX_CREATOR_NAME_LENGTH}
        value={state.creatorName}
        oninput={onCreatorNameInput}
        placeholder="例: 紡（未入力なら「アイナナ 好きな曲3選」）"
        class="w-full rounded-control border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-chrome-ink"
      />
    </div>

    <div>
      <span class="block text-xs font-semibold text-gray-600 mb-1">3曲の表示形式</span>
      <div class="inline-flex rounded-control border border-gray-300 bg-gray-100 p-0.5" role="group" aria-label="3曲の表示形式">
        <button
          type="button"
          data-testid="fav-mode-unranked"
          aria-pressed={!state.ranked}
          onclick={() => onRankedChange(false)}
          class="rounded px-3 py-1.5 text-sm font-medium transition-colors pressable {!state.ranked
            ? 'bg-chrome-ink text-white shadow-xs'
            : 'text-gray-700 hover:text-gray-900'}"
        >
          順位なし（3選）
        </button>
        <button
          type="button"
          data-testid="fav-mode-ranked"
          aria-pressed={state.ranked}
          onclick={() => onRankedChange(true)}
          class="rounded px-3 py-1.5 text-sm font-medium transition-colors pressable {state.ranked
            ? 'bg-chrome-ink text-white shadow-xs'
            : 'text-gray-700 hover:text-gray-900'}"
        >
          1位・2位・3位を表示
        </button>
      </div>
    </div>
  </div>

  <div class="mt-4 pt-4 border-t border-gray-100">
    <div class="flex items-center justify-between gap-2 flex-wrap mb-2">
      <span class="text-xs font-semibold text-gray-600">対象グループ枠（タップで表示 ON / OFF）</span>
      <button
        type="button"
        data-testid="fav-reset-all"
        onclick={onResetAll}
        class="text-xs font-medium text-gray-600 underline underline-offset-2 decoration-gray-400 hover:text-gray-900 hover:decoration-gray-900 pressable"
      >
        すべてリセット
      </button>
    </div>
    <div class="flex flex-wrap gap-2" role="group" aria-label="対象グループ枠">
      {#each FAV_SONG_GROUPS as group (group)}
        {@const enabled = state.enabledGroups.includes(group)}
        {@const pickedCount = countGroupSelected(group)}
        <button
          type="button"
          data-testid={`fav-group-chip-${group}`}
          aria-pressed={enabled}
          onclick={() => onToggleGroup(group)}
          class="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors pressable {enabled
            ? 'bg-chrome-ink text-white border-chrome-ink'
            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}"
        >
          <span>{group}</span>
          {#if pickedCount > 0}
            <span
              class="rounded-full px-1.5 py-0.2 text-[10px] tabular-nums {enabled
                ? 'bg-white/20 text-white'
                : 'bg-gray-200 text-gray-700'}"
            >
              {pickedCount}/3
            </span>
          {/if}
        </button>
      {/each}
    </div>
    <p class="mt-2 text-xs text-gray-500">
      「その他」にはフラウェ・ピタゴラス・ŹOOĻ内ペアなどの少人数ユニット曲、シャッフルユニット曲、グループ合同曲が含まれます。
    </p>
  </div>
</section>

<!-- グループごとの選曲エディタ -->
{#if state.enabledGroups.length === 0}
  <div class="surface-card p-8 text-center text-sm text-gray-500 mb-8">
    上のボタンから対象のグループ枠を 1 つ以上 ON にしてください。
  </div>
{:else}
  <div class="space-y-4 mb-8">
    {#each state.enabledGroups as group (group)}
      {@const spineMembers = GROUP_SPINE_MEMBERS[group]}
      {@const showArtist = SHOW_ARTIST_IN_GROUPS.has(group)}
      {@const slots = state.slotsByGroup[group]}
      {@const groupPicked = countGroupSelected(group)}
      <section
        data-testid={`fav-group-editor-${group}`}
        class="surface-card overflow-hidden flex"
        aria-label={`${group}の選曲`}
      >
        <!-- 左スパイン -->
        <div class="w-1.5 shrink-0 flex flex-col" aria-hidden="true">
          {#if spineMembers.length > 0}
            {#each spineMembers as member (member)}
              <span class="flex-1" style="background-color:{characterColor(member)}"></span>
            {/each}
          {:else}
            <span class="flex-1 bg-gray-400"></span>
          {/if}
        </div>

        <div class="flex-1 p-4 min-w-0">
          <div class="flex items-baseline justify-between gap-2 mb-3">
            <h2 class="text-base font-bold text-gray-900">{group}</h2>
            <span class="text-xs text-gray-500 tabular-nums">{groupPicked} / 3 曲選択中</span>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {#each slots as slot, idx (idx)}
              {@const song = slot.songId ? (catalogById.get(slot.songId) ?? null) : null}
              <div
                data-testid={`fav-slot-${group}-${idx}`}
                class="rounded-lg border border-gray-200 bg-gray-50/60 p-3 flex flex-col justify-between gap-2"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="text-xs font-bold text-gray-700 tabular-nums">{slotLabel(idx)}</span>
                  <div class="inline-flex items-center gap-1">
                    {#if idx > 0}
                      <button
                        type="button"
                        aria-label={`${group}の${slotLabel(idx)}を前と入れ替え`}
                        title="前の枠と並び替え"
                        onclick={() => onSwap(group, idx, idx - 1)}
                        class="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-600 hover:bg-gray-100 pressable"
                      >
                        ◀
                      </button>
                    {/if}
                    {#if idx < 2}
                      <button
                        type="button"
                        aria-label={`${group}の${slotLabel(idx)}を次と入れ替え`}
                        title="次の枠と並び替え"
                        onclick={() => onSwap(group, idx, idx + 1)}
                        class="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-600 hover:bg-gray-100 pressable"
                      >
                        ▶
                      </button>
                    {/if}
                    {#if song}
                      <button
                        type="button"
                        aria-label={`${group}の${slotLabel(idx)}をクリア`}
                        onclick={() => onClearSlot(group, idx)}
                        class="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] text-gray-500 hover:text-red-600 hover:bg-gray-100 pressable"
                      >
                        解除
                      </button>
                    {/if}
                  </div>
                </div>

                {#if song}
                  <button
                    type="button"
                    data-testid={`fav-slot-pick-${group}-${idx}`}
                    onclick={() => openPicker(group, idx)}
                    class="w-full text-left flex items-center gap-2.5 rounded-md bg-white p-2 border border-gray-200 hover:border-chrome-ink transition-colors cursor-pointer pressable"
                  >
                    <img
                      src={catalogSongImageUrl(song.image)}
                      alt=""
                      width="52"
                      height="52"
                      class="size-[52px] rounded object-cover bg-gray-100 shrink-0"
                    />
                    <div class="min-w-0 flex-1">
                      <p class="text-sm font-bold text-gray-900 line-clamp-2 leading-snug">{song.title}</p>
                      {#if showArtist}
                        <p class="mt-0.5 text-xs text-gray-500 truncate">{song.artist}</p>
                      {/if}
                      <p class="mt-0.5 text-[11px] text-gray-400">タップで変更</p>
                    </div>
                  </button>

                  <div>
                    <div class="flex items-center justify-between mb-0.5">
                      <label
                        for={`comment-${group}-${idx}`}
                        class="text-[11px] font-medium text-gray-500"
                      >
                        一言コメント（任意）
                      </label>
                      <span class="text-[10px] text-gray-400 tabular-nums">
                        {[...slot.comment].length}/{MAX_COMMENT_LENGTH}
                      </span>
                    </div>
                    <input
                      id={`comment-${group}-${idx}`}
                      data-testid={`fav-slot-comment-${group}-${idx}`}
                      type="text"
                      maxlength={MAX_COMMENT_LENGTH}
                      value={slot.comment}
                      oninput={(e) => onCommentInput(group, idx, e)}
                      placeholder="好きなポイントなど（任意）"
                      class="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-chrome-ink"
                    />
                  </div>
                {:else}
                  <button
                    type="button"
                    data-testid={`fav-slot-pick-${group}-${idx}`}
                    onclick={() => openPicker(group, idx)}
                    class="min-h-[84px] w-full rounded-md border border-dashed border-gray-300 bg-white hover:border-chrome-ink hover:bg-gray-50 text-sm font-medium text-gray-600 flex items-center justify-center gap-1.5 cursor-pointer transition-colors pressable"
                  >
                    <span class="text-base leading-none">+</span>
                    <span>曲を選ぶ</span>
                  </button>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      </section>
    {/each}
  </div>
{/if}

<!-- プレビュー & 共有アクション -->
<section aria-labelledby="fav-preview-heading" class="mb-8">
  <div class="flex items-baseline justify-between gap-2 flex-wrap mb-3">
    <h2 id="fav-preview-heading" class="text-lg font-bold text-display text-gray-900">
      画像プレビュー・SNS共有
    </h2>
    <span class="text-xs text-gray-500">0曲のグループ枠は自動的に画像から省かれます</span>
  </div>

  {#if totalSelected === 0}
    <div
      data-testid="fav-empty-preview"
      class="surface-card p-8 text-center text-sm text-gray-500"
    >
      楽曲を 1 曲以上選ぶと、ここに完成画像のプレビューと保存・X（Twitter）共有ボタンが表示されます。
    </div>
  {:else}
    <div class="surface-card p-4 mb-4">
      <div class="flex flex-wrap items-center gap-2.5">
        {#if webShareSupported}
          <button
            type="button"
            data-testid="fav-share-native"
            disabled={busyAction !== null}
            onclick={handleWebShare}
            class="inline-flex items-center gap-1.5 rounded-md bg-chrome-ink px-3.5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-chrome-ink-soft disabled:opacity-60 disabled:cursor-not-allowed pressable"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            {busyAction === 'share' ? '準備中…' : '画像ごと共有する'}
          </button>
        {/if}

        {#if clipboardSupported}
          <button
            type="button"
            data-testid="fav-copy-image"
            disabled={busyAction !== null}
            onclick={handleCopyImage}
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed pressable"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            {busyAction === 'copy' ? 'コピー中…' : '画像をコピー'}
          </button>
        {/if}

        <a
          href={xIntentUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="fav-open-x-intent"
          class="inline-flex items-center gap-1.5 rounded-md bg-chrome-ink px-3.5 py-2 text-sm font-semibold text-white hover:bg-chrome-ink-soft pressable"
        >
          <svg class="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          Xの投稿画面を開く
        </a>

        <span class="inline-flex items-center gap-1.5">
          <select
            aria-label="画像の保存形式"
            data-testid="fav-image-format"
            value={format}
            onchange={onFormatChange}
            disabled={busyAction !== null}
            class="rounded-md border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-700 disabled:opacity-60"
          >
            {#each SHARE_IMAGE_FORMATS as f (f.value)}
              <option value={f.value}>{f.label}</option>
            {/each}
          </select>
          <button
            type="button"
            data-testid="fav-download-image"
            disabled={busyAction !== null}
            onclick={handleDownload}
            class="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed pressable"
          >
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            {busyAction === 'download' ? '生成中…' : '画像をダウンロード'}
          </button>
        </span>
      </div>

      {#if statusMessage}
        <p data-testid="fav-status-message" class="mt-2.5 text-xs font-medium text-gray-700" role="status">
          {statusMessage}
        </p>
      {/if}
      <div class="mt-1">
        <InlineAlert message={errorMessage} />
      </div>

      <p class="mt-2.5 text-xs text-gray-500">
        スマホでは「画像ごと共有する」から直接 X アプリ等へ渡せます。PC では「画像をコピー」または「画像をダウンロード」したあと「Xの投稿画面を開く」から画像を貼り付けてポストしてください。
      </p>
    </div>

    <FavSongsSharePanel
      panelId={PANEL_ID}
      {heading}
      ranked={state.ranked}
      rows={activeRows}
    />
  {/if}
</section>

<SongPickerModal
  bind:this={pickerModal}
  {catalog}
  onPick={onPickSong}
  onClear={onClearSlot}
/>

<ModalDialog bind:this={confirmDialog} />
