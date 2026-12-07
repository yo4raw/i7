<script lang="ts">
  import { SITE_NAME, characterColor } from '../../lib/constants';
  import { catalogSongImageUrl } from '../../lib/favSongs/state';
  import type { ActiveFavGroupRow } from '../../lib/favSongs/types';

  type Props = {
    panelId?: string;
    heading: string;
    ranked: boolean;
    rows: readonly ActiveFavGroupRow[];
  };

  let { panelId = 'fav-songs-share-panel', heading, ranked, rows }: Props = $props();
</script>

<div class="overflow-x-auto pb-2">
  <div
    id={panelId}
    data-testid="fav-songs-share-panel"
    class="w-[1024px] shrink-0 rounded-xl border border-gray-200 shadow-lg overflow-hidden bg-white"
  >
    <!-- ヘッダー帯: modern-screenshot の幅丸めで折り返し重なりが起きないよう 1 行固定 -->
    <div class="bg-chrome-ink text-white px-4 py-2 flex items-baseline justify-between gap-4">
      <h2
        data-testid="fav-songs-share-heading"
        class="text-lg font-bold leading-snug whitespace-nowrap truncate"
      >
        {heading}
      </h2>
      <span class="text-xs font-semibold text-gray-300 whitespace-nowrap shrink-0">{SITE_NAME}</span>
    </div>

    <div class="divide-y divide-gray-200">
      {#each rows as row (row.group)}
        <div data-testid="fav-songs-share-row" data-group={row.group} class="flex items-stretch">
          <!-- 左グループ見出し + メンバーカラースパイン (ADR 0047: 色は線のみ・面は塗らない) -->
          <div class="w-28 shrink-0 flex items-stretch border-r border-gray-200 bg-gray-50">
            <div class="w-1.5 shrink-0 flex flex-col" aria-hidden="true">
              {#if row.spineMembers.length > 0}
                {#each row.spineMembers as member (member)}
                  <span class="flex-1" style="background-color:{characterColor(member)}"></span>
                {/each}
              {:else}
                <span class="flex-1 bg-gray-400"></span>
              {/if}
            </div>
            <div class="px-2.5 py-2 flex items-center min-w-0">
              <span class="text-sm font-bold text-gray-900 leading-tight break-words">{row.group}</span>
            </div>
          </div>

          <!-- 3 曲の横カード列 -->
          <div class="flex-1 grid grid-cols-3 divide-x divide-gray-100">
            {#each row.slots as slot (slot.slotIndex)}
              <div class="p-2.5 flex items-center gap-2.5 min-w-0">
                {#if slot.song}
                  <div class="relative size-[84px] shrink-0">
                    <img
                      src={catalogSongImageUrl(slot.song.image)}
                      alt={slot.song.title}
                      width="84"
                      height="84"
                      class="size-[84px] rounded-lg object-cover bg-gray-100 border border-gray-200/80"
                    />
                    {#if ranked}
                      <span
                        data-testid="fav-songs-rank-badge"
                        class="absolute -top-1.5 -left-1.5 rounded bg-chrome-ink px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums leading-none shadow-sm"
                      >
                        {slot.slotIndex + 1}位
                      </span>
                    {/if}
                  </div>
                  <div class="min-w-0 flex-1 flex flex-col justify-center">
                    <p class="text-[13px] font-bold leading-snug text-gray-900 line-clamp-2">
                      {slot.song.title}
                    </p>
                    {#if row.showArtist}
                      <div class="mt-0.5 flex items-center gap-1 min-w-0">
                        {#if slot.song.members && slot.song.members.length > 0}
                          <span class="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                            {#each slot.song.members as member (member)}
                              <span
                                class="size-2 rounded-full inline-block"
                                style="background-color:{characterColor(member)}"
                              ></span>
                            {/each}
                          </span>
                        {/if}
                        <span class="text-[11px] font-medium text-gray-600 truncate">
                          {slot.song.artist}
                        </span>
                      </div>
                    {/if}
                    {#if slot.comment}
                      <p
                        data-testid="fav-songs-share-comment"
                        class="mt-1 text-[11px] leading-snug text-gray-600 bg-gray-50 rounded px-1.5 py-1 border border-gray-100 line-clamp-2 break-all"
                      >
                        {slot.comment}
                      </p>
                    {/if}
                  </div>
                {:else}
                  <div
                    class="h-[84px] w-full rounded-lg border border-dashed border-gray-200 bg-gray-50/40 flex items-center justify-center text-xs text-gray-300"
                    aria-hidden="true"
                  >
                    —
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/each}
    </div>
  </div>
</div>
