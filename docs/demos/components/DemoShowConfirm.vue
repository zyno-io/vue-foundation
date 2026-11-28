<template>
    <div data-testid="demo-confirm">
        <button @click="handleConfirm">Show Confirm</button>
        <span v-if="result" class="result" style="margin-left: 12px; font-size: 13px; color: var(--vp-c-text-2)">{{ result }}</span>
    </div>
</template>

<script lang="ts" setup>
import { showConfirm } from '@zyno-io/vue-foundation';
import { ref } from 'vue';

const result = ref('');

async function handleConfirm() {
    const ok = await showConfirm('Confirm Action', 'Do you want to proceed?');
    result.value = ok ? 'Confirmed' : 'Canceled';
}
</script>
