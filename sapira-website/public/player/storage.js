const sapiraStorage = (() => {
  try {
    const store = window.localStorage;
    store.getItem("sapira.web.lang");
    return store;
  } catch {
    const values = new Map();
    return {
      getItem(key) { return values.get(key) ?? null; },
      setItem(key, value) { values.set(key, String(value)); },
      removeItem(key) { values.delete(key); }
    };
  }
})();
