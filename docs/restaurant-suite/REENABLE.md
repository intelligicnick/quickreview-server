# Re-enable QuickPick Restaurant Suite (plugin)

Restaurant suite **code and routes stay in the repo**. Marketplace listing and merchant UI are hidden unless you opt in.

## Server

```bash
RESTAURANT_SUITE_PLUGIN_ENABLED=true
```

Restart the API.

## Client

```bash
VITE_RESTAURANT_SUITE_PLUGIN_ENABLED=true
```

Rebuild or restart Vite.

## Checklist

1. Both flags `true`
2. API restart
3. Client rebuild
4. Super Admin: plugin **Published** at `/admin/plugins`
5. Merchants: install from Marketplace → Plugin store