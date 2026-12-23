=== Carsua vehicle check ===
Contributors:      carsua
Tags:              vin, license plate, vehicle, ukraine
Requires at least: 6.9
Tested up to:      7.2
Requires PHP:      8.1
Stable tag:        0.1.0
License:           GPL-2.0-or-later
License URI:       https://www.gnu.org/licenses/gpl-2.0.html

Let visitors check a Ukrainian vehicle by plate number or VIN on carsua.app.

== Description ==

A small form for dealer, forum and insurance sites. The visitor types a plate number or a VIN, and the result opens on [carsua.app](https://carsua.app) in a new tab. A second block shows which car brands are the most common in the regions of Ukraine.

* A block (**Carsua vehicle check**) and a shortcode, `[carsua_check]`.
* A block (**Carsua brands by region**): the leading brand of every region, or the top 5 of one region, from the public registry statistics of carsua.app.
* Takes your theme's colors and fonts, or a light or dark box.
* Ukrainian, Russian and English.
* Without JavaScript the visitor gets a link to carsua.app.

= What is sent to carsua.app =

The plugin sends nothing and stores nothing about your visitors.

If you use the brands by region block, your server requests `https://carsua.app/api/stats/region-brands` at most once a day (every 5 minutes while carsua.app cannot be reached) and caches the answer. The request carries no visitor data; like any WordPress request it names your WordPress version and site address in its User-Agent.

When a visitor submits the form or follows the link, their browser opens carsua.app with:

* the plate number or VIN they typed,
* the result language,
* your site's domain (`ref=wp-example.com`), so carsua.app can see which sites send visitors.

carsua.app is a separate service: [about and privacy](https://carsua.app/about).

== Installation ==

1. Upload the `carsua` folder to `/wp-content/plugins/`, or install the zip under Plugins → Add New → Upload.
2. Activate the plugin.
3. Add the block, or the shortcode, to a page.
4. Optional: choose the language and colors under Settings → Carsua.

== Frequently Asked Questions ==

= Why does the region block say statistics are not available? =

Your server could not get them from carsua.app. It tries again after a few minutes.

= Why does the block show nothing? =

It was switched off under Settings → Carsua → Enabled blocks.

= Does the plugin check that the number is valid? =

No. carsua.app does that when the page opens.

== Changelog ==

= 0.1.0 =
* First version: the vehicle check block, the shortcode, the brands by region block and the settings page.
