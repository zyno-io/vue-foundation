# v-tooltip

Displays a tooltip that follows the cursor on hover. The tooltip auto-positions to stay within the viewport.

## Usage

```vue
<!-- String binding -->
<button v-tooltip="'Click to save'">Save</button>

<!-- Using tip attribute -->
<span v-tooltip tip="Help text">?</span>

<!-- HTML content -->
<div v-tooltip="'<strong>Bold</strong> text'" html>Info</div>

<!-- Show alert on mobile tap -->
<span v-tooltip="'Details here'" alert-on-tap>?</span>

<!-- A tip that only names the menu its button opens: keep it out of that menu on touch -->
<button v-tooltip.no-menu="'More actions'" @click="openMenu"><i class="fa fa-ellipsis" /></button>

<!-- Disable tooltip conditionally -->
<span v-tooltip="isActive ? 'Active' : null">Status</span>
```

## Options

| Attribute      | Description                                                    |
| -------------- | -------------------------------------------------------------- |
| `tip`          | Tooltip text via HTML attribute (alternative to binding value) |
| `html`         | Render tooltip content as HTML                                 |
| `alert-on-tap` | Show an alert dialog on mobile tap instead of tooltip          |

Pass `null` as the binding value to conditionally disable the tooltip.

A click anywhere inside the element hides the tooltip, even one whose handler stops propagation. When a tap opens a [context menu](../helpers/context-menu.md#tooltips-on-touch) from the element or something inside it, the menu shows the tooltip's text at its top instead. Add the `.no-menu` modifier to keep it out, e.g. on an icon button whose tip just names the menu; an ancestor's tooltip doesn't take its place.

Style the tooltip with the `.vf-tooltip` CSS class.

## Demo

<DemoContainer>
  <DemoTooltip />
  <template #source>

<<< @/demos/directives/DemoTooltip.vue

  </template>
</DemoContainer>

<script setup>
import DemoTooltip from '../demos/directives/DemoTooltip.vue';
</script>
