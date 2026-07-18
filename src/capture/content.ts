// Content script entry.
//
// Deliberately NOT declared in manifest.json. A declared content script runs on
// every page you visit; the spec requires activeTab with injection only after an
// explicit user action. This file is injected on demand via
// chrome.scripting.executeScript in WP4, which needs no manifest declaration.

export {};

console.debug('CopyTo content script loaded.');
