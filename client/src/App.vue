<script setup lang="ts">
import { onShow } from "@dcloudio/uni-app";
import { useConnectionStore } from "./stores/connection";
import "./styles/tokens.css";

const connection = useConnectionStore();
onShow(() => connection.start());
</script>

<style>
page {
  background-color: var(--gy-color-canvas);
  color: var(--gy-color-ink);
  font-family: var(--gy-font-family);
}
</style>
