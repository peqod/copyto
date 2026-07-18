import { mount } from 'svelte';
import App from './App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('CopyTo dashboard: #app not found');

export default mount(App, { target });
