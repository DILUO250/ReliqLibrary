<script setup lang="ts">
import { computed } from 'vue'
import type { Dice } from '@rtl/shared'
import { diceRangeLabel, diceSpecials } from '@rtl/shared'
import CardIcon from '@/app/pages/utility/turris/card/CardIcon.vue'
import DiceSpecialTag from '@/app/pages/utility/turris/terms/DiceSpecialTag.vue'
import { dieIcon } from '@/app/pages/utility/turris/card/cardPresentation'
import { useSpecialDiceMap } from '@/features/turris/terms/useSpecialDice'

const props = defineProps<{ die: Dice; index: number; light: boolean }>()
const specialDiceMap = useSpecialDiceMap()
const specials = computed(() => diceSpecials(props.die).slice(0, 2))
const range = computed(() => diceRangeLabel(props.die) || '—')
const circled = computed(() => '①②③④⑤⑥⑦⑧⑨⑩'[props.index] ?? `(${props.index + 1})`)
</script>

<template>
  <div class="dc-chip">
    <span class="dc-no">{{ circled }}</span>
    <span class="dc-icon"><CardIcon :name="dieIcon(die.baseType)" /></span>
    <span class="dc-range">{{ range }}</span>
    <span class="dc-name">{{ die.baseType || '未设骰子' }}</span>
    <div class="dc-specials">
      <span v-for="slot in [0, 1]" :key="slot" class="dc-special" :class="{ 'is-empty': !specials[slot] }">
        <DiceSpecialTag v-if="specials[slot]" :special="specials[slot]!" :map="specialDiceMap" :on-light="light" />
      </span>
    </div>
  </div>
</template>

<style scoped>
.dc-chip {
  position: relative; flex: none; width: 100%; height: 3.2em; min-width: 0;
  display: grid; grid-template-columns: 2.4em minmax(0, 1fr); grid-template-rows: 1em .68em .68em;
  align-content: center; column-gap: .1em; row-gap: .04em;
  padding: .12em .2em .12em .12em;
  color: var(--ink);
  background-color: #d6c8a5; background-image: var(--mat-chip-image); background-size: cover;
  border: 1px solid var(--mat-chip-edge); border-right: 0; border-radius: .22em 0 0 .22em;
  box-shadow: 0 .09em .14em rgba(0,0,0,.26);
}
.dc-icon {
  position: relative; grid-column: 1; grid-row: 1 / 3; align-self: center; justify-self: center;
  display: block; width: 1.55em; height: 1.55em; padding: .2em;
  color: var(--mat-chip-icon); border: 1px solid color-mix(in srgb, var(--mat-chip-edge) 50%, transparent);
  border-radius: .24em; background: rgba(255,255,255,.1); box-sizing: border-box;
}
.dc-icon > svg { display: block; width: 100%; height: 100%; }
.dc-no {
  position: absolute; left: -.04em; top: -.04em; z-index: 7;
  display: grid; place-items: center; width: 1.45em; height: 1.45em; box-sizing: border-box;
  color: var(--mat-chip-range); background: var(--mat-chip-edge); border: 1px solid var(--mat-chip-range); border-radius: 50%;
  font-size: .75em; font-weight: 700; line-height: 1; box-shadow: 0 .06em .12em rgba(0,0,0,.3);
}
.dc-range {
  position: relative; z-index: 6; grid-column: 2; grid-row: 1; align-self: center; justify-self: end;
  color: var(--mat-chip-range); font-size: 1em; font-weight: 600; line-height: 1;
  text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; text-shadow: none;
}
.dc-name {
  grid-column: 1; grid-row: 3; align-self: center; justify-self: center; min-width: 0;
  color: var(--c-ink, var(--ink)); font-size: .6em; line-height: 1;
  text-align: center; white-space: nowrap;
}
.dc-specials {
  grid-column: 2; grid-row: 2 / 4;
  display: grid; grid-template-rows: repeat(2, .68em); gap: .25em;
  min-width: 0;
}
.dc-special {
  min-width: 0; font-size: .6em; font-weight: 600; line-height: 1.05;
  white-space: nowrap; overflow: visible;
}
.dc-special.is-empty { visibility: hidden; }
.shm .dc-icon { transform: rotate(45deg); }
.shm .dc-icon > svg { transform: rotate(-45deg); }
</style>
