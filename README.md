# Doctor Ubaiduloev Clinic

Сайти иттилоотии responsive бо frontend-и HTML/CSS/JS ва backend-и Node.js/Express барои дархостҳои навбат.

## Иҷрои маҳаллӣ

```bash
npm install
# PowerShell: $env:ADMIN_TOKEN="token-и-махфӣ"
npm start
```

Сайт дар `http://localhost:3000` кушода мешавад. API-и админ: `GET /api/appointments` ва `PATCH /api/appointments/:id` бо header-и `x-admin-token`.

Панели админ дар `http://localhost:3000/admin.html` аст. Token-ро танҳо ба корманди масъул диҳед; онро ба GitHub ё ба frontend нагузоред.

Дархостҳо танҳо `pending` сабт мешаванд ва худкор тасдиқ намешаванд. Ин MVP дархостҳоро дар JSON-и маҳаллӣ нигоҳ медорад. Барои маълумоти воқеии беморон пеш аз production storage-и рамзгузоришуда, HTTPS, rate limiting, audit log, backup ва хидмати боэътимоди огоҳсозӣ лозим аст.
