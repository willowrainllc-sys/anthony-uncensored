# Native Android shells — Anthony + Freechat Uncensored

One native Kotlin shell, two product flavors. WebView loads the live site;
AdMob banner (bottom) + interstitial (JS bridge `UncensoredNative.showInterstitial()`);
Google Play Billing via `UncensoredNative.subscribe()`, restore via
`restorePurchases()`, entitlement via `isEntitled()` + `uncensored-entitlement` event.

## Flavors / proposed packages (confirm at Play Console creation — package is permanent)
- anthony: `com.anthonyuncensored.app`, anthonyuncensored.com,
  AdMob app ca-app-pub-8342526622040297~6938965248, banner /6270403917, interstitial /8604923217,
  Play product `anthony_uncensored_pro_monthly`
- freechat: `com.freechatuncensored.app`, freechatuncensored.com,
  AdMob app ca-app-pub-8342526622040297~4952618662, banner /8335807393, interstitial /4737830393,
  Play product `freechat_uncensored_pro_monthly`
No test/sample ad IDs anywhere. Manifest APPLICATION_ID per flavor.

## Play subscription to create in Console (code-ready, NOT yet created/verified)
For EACH app only: subscription product above, base plan `monthly` $15.00/month
auto-renewing, offer `free-trial-7d`: 7-day free trial, card required,
cancel anytime during trial no charge, then auto-renews $15/month unlimited.
Do not create until package/Console ownership verified. No Play upload
without Anthony approval + upload-key custody verified.

## Build (needs JDK 17 + Android SDK + Gradle wrapper; not in agent VM)
`gradle :app:bundleAnthonyRelease :app:bundleFreechatRelease`
Unsigned until release keystore configured by key holder; not upload-ready signed.
AdMob stays Limited until store listing linked + app-ads.txt crawled.
