/** Shown in Plugin Store long description and merchant settings. */
export const RESTAURANT_SUITE_USAGE_GUIDE = `HOW TO USE — QuickPick Restaurant Suite

Before you start
• QuickPick must be set up for this location (menu + cart/orders enabled).
• This location should be category Restaurant or Cafe/Bakery.
• Super Admin must publish this plugin; you install it from Marketplace → Plugin store.

1) Install & activate
• Marketplace → search "Restaurant Suite" → Get plugin.
• My plugins → ensure status is Active.

2) Turn on modules (optional)
• Open Restaurant settings from the sidebar.
• Default on: Tables & QR, Waiters, Customer assistance, Kitchen KOT, Table billing.
• Enable Reservations, KDS, Analytics, Upsell, etc. when you need them.

3) Create tables
• Restaurant → Manage tables → add table names (e.g. T1, T2).
• Each table gets a secure token. Guest menu URL:
  https://YOUR-DOMAIN/go/YOUR-MENU-SLUG?t=TABLE_TOKEN
• Share that link or print a QR that points to it (QR codes & standees can use the same target URL).
• Use Replace QR link under Manage tables to invalidate a printed code.

4) Guest ordering
• Customer scans QR → menu opens with table number.
• They add items and place order (same QuickPick cart).
• Orders appear under QuickPick → Orders and on Restaurant → Live tables.

5) Guest requests
• Guests can request water, a bill or staff assistance from their table link.
• Open Live tables → Guest requests. Refresh to see new requests, then mark each complete after helping the guest.

6) Table billing
• Open Live tables and select Review bill. Check each item and select Generate bill.
• If someone adds or cancels an order, review the current items and select Regenerate bill.
• After receiving payment, select Mark as paid and confirm the amount. This closes the table and completes the billed orders.
• Marking a bill paid records payment received separately. It does not charge the guest.

7) Staff integrations
• The restaurant API supports staff PIN sign-in, waiter orders and kitchen tickets. Ask your administrator about access.`;
