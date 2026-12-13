# Crème Noire Till

Order entry for the Crème Noire stall. It records each order (cash or QR), shows the profit for any day, and exports the orders to Excel. It runs in a browser on an iPad and needs no account or subscription.

## How it stores data

Every order is saved **on the device**, in the browser's own storage. Nothing is sent anywhere unless you turn on the online backup (next section).

- Two iPads do not share orders with each other.
- If the browser data is cleared or the iPad is lost, the orders are gone unless you have a backup.
- A backup file is saved by itself once a day, when you save the cash count at closing in **Daily profit** (switch this off in **Export › Backup**). The button with the disk icon at the top right of every screen saves one at any time.
- The file is only safe once it is off the iPad. Set **Settings › Apps › Safari › Downloads** to **iCloud Drive** so every backup goes there. **Export › Backup › Restore from a backup file** reads one back in.

## Online backup (Firebase)

With the online backup on, every order, spending entry and menu change is copied to your own Firebase project moments after it is saved. The iPad stays the working copy, so the till still works without internet and catches up when it is back.

Set it up once:

1. Go to https://console.firebase.google.com, sign in with a Google account and **create a project** (Analytics is not needed).
2. **Build › Firestore Database › Create database**. Choose a location near you (for example `asia-southeast1`, Singapore) and start in **production mode**.
3. In Firestore, open the **Rules** tab, replace everything with the contents of `firestore.rules` from this folder, and **Publish**.
4. **Build › Authentication › Get started › Email/Password › Enable**. Then **Users › Add user** and enter the email and a strong password you will use in the till.
5. **Project settings (gear icon) › General › Your apps › Web (`</>`)**, register an app, and copy `apiKey` and `projectId` into `firebase-config.js`. Commit and push.
6. In the till, open **Export › Online backup** and sign in with the email and password from step 4.

- The status at the top right reads **Backed up online** when everything is copied, and **Waiting to back up online** while changes are queued.
- On a new or second device, open the same address and sign in with the same account. It reads back everything it does not have.
- The values in `firebase-config.js` are not secret. The sign-in and the rules in step 3 are what protect the data, so never leave the database in test mode.
- Two devices that sell on the same day are merged order by order, but the stock count is not shared live between them.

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
  - **Add another charge**: type in a one-off amount such as a delivery fee or an event package.
  - **Mark sold out**: tap it, then tap the items that have run out. They come back by themselves the next day.
  - **Enter an order from an earlier day**: for sales written on paper while the iPad was not in use.
- **Daily profit**: sales, cost, profit and order count for a day, split by cash and QR. Cancelling an order asks for a reason. The **Cash drawer check** compares the cash you count at closing with the float plus the day's cash sales.
- **Dashboard**: for the last 7 days, 30 days, this month or any From and To dates you choose: sales by group (pie chart), sales each day, best sellers, busiest hours, average order, and money spent vs sales with the gain or loss. Log what you spend at the bottom of this screen and give it a type; one-off equipment is also shown separately so it does not hide how day-to-day trading is going.
- **Menu & stock**: add, edit or hide items. Each has a selling price and a cost to make. Profit is sales minus cost, so set the costs.
  - **Stock**: type how many of each item you have in the Stock column and tap Submit (bottom right). Every saved order takes its quantities off, Sell shows how many are left, and at 0 the item shows as sold out until you add stock. Cancelling an order from today gives its stock back. Items left empty are not counted and show “-”.
- **Export**: Excel file for any date range (Daily summary, Orders, Items sold, By item, Spending), plus backup and restore. A reminder appears on every screen when the last backup is more than 3 days old.

## Change the app

- The page is `src/till.html`. The starter menu and prices are in `build.py`.
- Run `python build.py` to rebuild `index.html` and the other site files (needs Python with Pillow).
- Raise `VERSION` in `build.py` when you publish a change, so iPads fetch the new files.
- Run `python tests/run.py` to run the browser tests (Windows with Microsoft Edge). Add `--verbose` to list every check.

The starter menu loads only the first time the app opens on a device. After that, change prices in the app's Menu screen.

To send a menu change to devices that already have a menu (a new poster, for example), add it to `MENU_PATCH` in `build.py` and raise `MENU_REV`. Each device applies it once, and skips any item whose price or name was changed by hand in the app.

The Excel library, `xlsx.full.min.js`, is SheetJS Community Edition 0.18.5 (Apache-2.0).
