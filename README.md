# Crème Noire Till

Order entry for the Crème Noire stall. It records each order (cash or QR), shows the profit for any day, and exports the orders to Excel. It runs in a browser on an iPad and needs no account or subscription.

## How it stores data

Every order is saved **on the device only**, in the browser's own storage. Nothing is sent to a server.

- Two iPads do not share orders with each other.
- If the browser data is cleared or the iPad is lost, the orders are gone unless you have a backup.
- Open **Export › Backup › Download backup file** often and keep the file somewhere else (iCloud Drive, email). **Restore from a backup file** reads it back in.

## Put it online with GitHub Pages

1. Create a repository on your GitHub account and push this folder to it.
2. In the repository, open **Settings › Pages**, choose **Deploy from a branch**, pick the `main` branch and the `/ (root)` folder, then save.
3. After a minute the app is at `https://<your-username>.github.io/<repository-name>/`.

GitHub Pages on a free account needs a public repository. The repository holds the app and the starter menu, never your orders.

## Install it on the iPad

1. Open the address above in **Safari**.
2. Tap **Share › Add to Home Screen**.
3. Open it from the home-screen icon from then on. It keeps working without internet after the first visit.

Always use the same home-screen icon. Safari and the home-screen app keep separate data.

## Screens

- **Sell**: tap items, choose Cash or QR, save. For cash, tap or type the amount received to see the change.
- **Daily profit**: sales, cost, profit and order count for a day, split by cash and QR. Orders can be cancelled or restored.
- **Dashboard**: for the last 7 days, 30 days or this month: sales by group (pie chart), sales each day, best sellers, and money spent vs sales with the gain or loss. Log what you spend (ingredients, packaging, gas, rent) at the bottom of this screen.
- **Menu**: add, edit or hide items. Each has a selling price and a cost to make. Profit is sales minus cost, so set the costs.
- **Export**: Excel file for any date range (Daily summary, Orders, Items sold, By item), plus backup and restore.

## Change the app

- The page is `src/till.html`. The starter menu and prices are in `build.py`.
- Run `python build.py` to rebuild `index.html` and the other site files (needs Python with Pillow).
- Raise `VERSION` in `build.py` when you publish a change, so iPads fetch the new files.
- Run `python tests/run.py` to run the browser tests (Windows with Microsoft Edge). Add `--verbose` to list every check.

The starter menu loads only the first time the app opens on a device. After that, change prices in the app's Menu screen.

The Excel library in `vendor/` is SheetJS Community Edition 0.18.5 (Apache-2.0).
