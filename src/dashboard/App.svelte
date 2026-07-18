<script lang="ts">
  import { FORMAT_VERSION } from '../core/format';
</script>

<main>
  <h1>CopyTo</h1>
  <p>Scaffold only. No capture, no vault, nothing saved yet.</p>
  <p class="meta">Vault format v{FORMAT_VERSION}</p>
</main>

<style>
  :global(body) {
    margin: 0;
    font-family: system-ui, sans-serif;
    line-height: 1.5;
  }

  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 3rem 1.5rem;
  }

  h1 {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
  }

  p {
    margin: 0 0 0.5rem;
  }

  .meta {
    color: #666;
    font-size: 0.875rem;
  }

  @media (prefers-color-scheme: dark) {
    :global(body) {
      background: #16161a;
      color: #e8e8ea;
    }

    .meta {
      color: #9a9aa2;
    }
  }
</style>
