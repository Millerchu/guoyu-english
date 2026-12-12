<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { useConnectionStore } from "./stores/connection";
import { useParentStore } from "./stores/parent";
import "./styles/tokens.css";

const connection = useConnectionStore();
const parent = useParentStore();
onShow(() => {
  parent.activeSession();
  connection.start();
});
</script>

<style>
page {
  background-color: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-family: var(--gy-font-family);
}
</style>
