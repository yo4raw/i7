<script lang="ts">
  import { tick } from 'svelte';
  import { characterColor } from '../../lib/constants';
  import { catalogSongImageUrl, filterCatalogSongs } from '../../lib/favSongs/state';
  import type { CatalogSong, FavSongGroup } from '../../lib/favSongs/types';
  import { materialIn, materialOut } from '../../lib/motion';

  type Props = {
    catalog: readonly CatalogSong[];
    onPick: (group: FavSongGroup, slotIndex: number, songId: string) => void;
    onClear: (group: FavSongGroup, slotIndex: number) => void;
  };

  let { catalog, onPick, onClear }: Props = $props();

  let visible = $state(false);
  let targetGroup = $state<FavSongGroup>('IDOLiSH7');
  let targetSlotIndex = $state(0);
  let slotLabel = $state('');
  let currentSongId = $state<string | null>(null);
  let otherSelectedIds = $state<Set<string>>(new Set());
  let query = $state('');

  // oxlint-disable-next-line no-unassigned-vars -- Svelte bind:this 代入を静的解析できず誤検知
  let dialogEl: HTMLDialogElement | undefined;
  // oxlint-disable-next-line no-unassigned-vars -- 同上
  let searchInputEl: HTMLInputElement | undefined;

  const filtered = $derived(filterCatalogSongs(catalog, targetGroup, query));

  export async function open(opts: {
    group: FavSongGroup;
    slotIndex: number;
    label: string;
    currentId: string | null;
    disabledIds: Iterable<string>;
  }): Promise<void> {
    targetGroup = opts.group;
    targetSlotIndex = opts.slotIndex;
    slotLabel = opts.label;
    currentSongId = opts.currentId;
    otherSelectedIds = new Set(opts.disabledIds);
    query = '';
    visible = true;
    await tick();
    dialogEl?.showModal();
    searchInputEl?.focus();
  }

  export function close(): void {
    dialogEl?.close();
    visible = false;
  }

  function handleSelect(song: CatalogSong) {
    if (otherSelectedIds.has(song.id)) return;
    onPick(targetGroup, targetSlotIndex, song.id);
    close();
  }

  function handleClear() {
    onClear(targetGroup, targetSlotIndex);
    close();
  }

  function onNativeCancel(event: Event) {
    event.preventDefault();
    close();
  }

  function onBackdropClick(event: MouseEvent) {
    if (event.target === dialogEl) close();
  }
</script>

{#if visible}
  <dialog
    bind:this={dialogEl}
    class="song-picker-dialog surface-card w-full max-w-xl shadow-overlay"
    aria-modal="true"
    aria-labelledby="song-picker-title"
    oncancel={onNativeCancel}
    onclick={onBackdropClick}
    data-testid="song-picker-modal"
    in:materialIn
    out:materialOut
  >
    <div class="flex flex-col max-h-[82vh]">
      <div class="p-4 border-b border-gray-200 shrink-0">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 id="song-picker-title" class="text-base font-bold text-gray-900">
            楽曲を選択 — <span>{targetGroup}</span>（{slotLabel}）
          </h2>
          <button
            type="button"
            class="text-gray-400 hover:text-gray-700 text-xl leading-none px-1.5 py-0.5 pressable"
            aria-label="楽曲選択を閉じる"
            onclick={close}
          >
            &times;
          </button>
        </div>
        <div class="flex items-center gap-2">
          <input
            bind:this={searchInputEl}
            bind:value={query}
            type="search"
            placeholder="曲名・歌唱者名で検索"
            aria-label="曲名・歌唱者名で検索"
            data-testid="song-picker-search"
            class="flex-1 rounded-control border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-chrome-ink"
          />
          <span class="text-xs text-gray-500 tabular-nums shrink-0">{filtered.length}曲</span>
        </div>
      </div>

      <div class="overflow-y-auto flex-1 divide-y divide-gray-100 p-2" data-testid="song-picker-list">
        {#each filtered as song (song.id)}
          {@const isOtherPicked = otherSelectedIds.has(song.id)}
          {@const isCurrent = currentSongId === song.id}
          <button
            type="button"
            disabled={isOtherPicked}
            data-pick-song={song.id}
            onclick={() => handleSelect(song)}
            class="w-full text-left flex items-center gap-3 p-2 rounded-lg transition-colors {isOtherPicked
              ? 'opacity-45 cursor-not-allowed bg-gray-50'
              : isCurrent
                ? 'bg-gray-100 hover:bg-gray-200/70'
                : 'hover:bg-gray-50 cursor-pointer'}"
          >
            <img
              src={catalogSongImageUrl(song.image)}
              alt=""
              width="48"
              height="48"
              loading="lazy"
              class="size-12 rounded-md object-cover bg-gray-100 border border-gray-200/80 shrink-0"
            />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold text-gray-900 truncate">{song.title}</p>
              <div class="mt-0.5 flex items-center gap-1.5 min-w-0">
                {#if song.members && song.members.length > 0}
                  <span class="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                    {#each song.members as member (member)}
                      <span
                        class="size-2 rounded-full inline-block"
                        style="background-color:{characterColor(member)}"
                      ></span>
                    {/each}
                  </span>
                {/if}
                <span class="text-xs text-gray-500 truncate">{song.artist}</span>
              </div>
            </div>
            {#if isOtherPicked}
              <span class="text-[11px] font-medium text-gray-500 bg-gray-200 px-2 py-0.5 rounded shrink-0">
                他枠で選択中
              </span>
            {:else if isCurrent}
              <span class="text-[11px] font-bold text-white bg-chrome-ink px-2 py-0.5 rounded shrink-0">
                選択中
              </span>
            {/if}
          </button>
        {:else}
          <p class="py-10 text-center text-sm text-gray-400">一致する楽曲がありません</p>
        {/each}
      </div>

      <div class="p-3 border-t border-gray-200 flex items-center justify-between gap-2 shrink-0">
        {#if currentSongId !== null}
          <button
            type="button"
            data-testid="song-picker-clear"
            class="text-sm font-medium text-red-600 hover:underline px-2 py-1 pressable"
            onclick={handleClear}
          >
            この枠を空にする
          </button>
        {:else}
          <span></span>
        {/if}
        <button
          type="button"
          class="rounded-control bg-gray-100 hover:bg-gray-200 px-4 py-2 text-sm font-medium text-gray-700 pressable"
          onclick={close}
        >
          閉じる
        </button>
      </div>
    </div>
  </dialog>
{/if}

<style>
  .song-picker-dialog {
    border: none;
    padding: 0;
    margin: auto;
    max-width: min(36rem, calc(100vw - 1.5rem));
  }

  .song-picker-dialog::backdrop {
    background: rgb(0 0 0 / 0.4);
  }
</style>
