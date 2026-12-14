# zaina-beauty online shop — enhanced prototype

Arabic-first, responsive storefront prototype for the NURA launch in Amman.

## Included
- Arabic/English storefront and product categories
- Product cards, cart, stock-aware add-to-cart and checkout
- Checkout fields for Amman delivery address and both payment choices
- Local admin panel for product entry, stock, order status, WhatsApp notification link, and delivery-fee setting
- JSON order export

## Open
Open `index.html` in a modern browser. Admin panel: add `#admin` to the URL, or press `Ctrl + Shift + A` on desktop.

## Important production limitations
This is still a browser-only prototype. Products, stock, settings, and orders are stored in that browser's local storage. They are not shared across devices and orders are not sent to a secure server. WhatsApp uses a click-to-chat handoff, not an automated WhatsApp Business API. The online-payment option is only recorded as a requested method; no money is charged until a Jordan-supported payment gateway is contracted and integrated. Do not use this prototype to accept real customer orders as a live production store.

## Required before public launch
1. Deploy a secure backend and database with authenticated admin access.
2. Connect a payment gateway and test payment callbacks/refunds.
3. Configure delivery zones, actual delivery fees, and dispatch workflow.
4. Connect WhatsApp Business messaging if automated notifications are required.
5. Add verified product images, names, prices, stock, return/privacy policies, and business contact details.
6. Configure domain, hosting, SSL, backups, and security monitoring.
