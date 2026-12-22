package com.willowrain.uncensoredshell
import android.annotation.SuppressLint
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import androidx.appcompat.app.AppCompatActivity
import com.android.billingclient.api.*
import com.google.android.gms.ads.*
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback

/**
 * Native Play shell for Anthony + Freechat Uncensored (flavors).
 * Terms (both): 7-day free trial, card required, cancel in trial no charge,
 * auto-renews $15/month unlimited. Play products must be created in Play
 * Console before purchase works; see mobile/android/README.md.
 */
class MainActivity : AppCompatActivity(), PurchasesUpdatedListener {
 private lateinit var web: WebView
 private var interstitial: InterstitialAd? = null
 private lateinit var billing: BillingClient
 @Volatile private var entitled = false

 @SuppressLint("SetJavaScriptEnabled")
 override fun onCreate(s: Bundle?) {
  super.onCreate(s)
  MobileAds.initialize(this) {}
  val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
  web = WebView(this).apply {
   layoutParams = LinearLayout.LayoutParams(-1, 0, 1f)
   settings.javaScriptEnabled = true; settings.domStorageEnabled = true
   webViewClient = WebViewClient(); webChromeClient = WebChromeClient()
   addJavascriptInterface(Bridge(), "UncensoredNative")
   loadUrl(BuildConfig.SITE_URL)
  }
  root.addView(web)
  val banner = AdView(this).apply {
   setAdSize(AdSize.BANNER); adUnitId = BuildConfig.ADMOB_BANNER
   loadAd(AdRequest.Builder().build())
  }
  root.addView(banner)
  setContentView(root)
  loadInterstitial(); startBilling()
 }
 private fun loadInterstitial() {
  InterstitialAd.load(this, BuildConfig.ADMOB_INTERSTITIAL, AdRequest.Builder().build(),
   object : InterstitialAdLoadCallback() {
    override fun onAdLoaded(ad: InterstitialAd) { interstitial = ad }
    override fun onAdFailedToLoad(e: LoadAdError) { interstitial = null }
   })
 }
 inner class Bridge {
  @JavascriptInterface fun showInterstitial() { runOnUiThread { interstitial?.show(this@MainActivity); loadInterstitial() } }
  @JavascriptInterface fun subscribe() { runOnUiThread { launchSubscription() } }
  @JavascriptInterface fun restorePurchases() { queryPurchases() }
  @JavascriptInterface fun isEntitled(): Boolean = entitled
  @JavascriptInterface fun productId(): String = BuildConfig.PLAY_PRODUCT_ID
 }
 private fun startBilling() {
  billing = BillingClient.newBuilder(this).setListener(this).enablePendingPurchases(
   PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build()).build()
  billing.startConnection(object : BillingClientStateListener {
   override fun onBillingSetupFinished(r: BillingResult) { if (r.responseCode == BillingClient.BillingResponseCode.OK) queryPurchases() }
   override fun onBillingServiceDisconnected() {}
  })
 }
 private fun queryPurchases() {
  if (!::billing.isInitialized) return
  billing.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { _, purchases ->
   entitled = purchases.any { it.products.contains(BuildConfig.PLAY_PRODUCT_ID) && it.purchaseState == Purchase.PurchaseState.PURCHASED }
   purchases.forEach { acknowledge(it) }
   runOnUiThread { web.evaluateJavascript("window.dispatchEvent(new CustomEvent('uncensored-entitlement',{detail:{entitled:$entitled}}))", null) }
  }
 }
 private fun acknowledge(p: Purchase) {
  if (p.purchaseState == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged) {
   billing.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) {}
  }
 }
 override fun onPurchasesUpdated(r: BillingResult, purchases: MutableList<Purchase>?) {
  if (r.responseCode == BillingClient.BillingResponseCode.OK) { purchases?.forEach { acknowledge(it) }; queryPurchases() }
 }
 private fun launchSubscription() {
  val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(
   QueryProductDetailsParams.Product.newBuilder().setProductId(BuildConfig.PLAY_PRODUCT_ID)
    .setProductType(BillingClient.ProductType.SUBS).build())).build()
  billing.queryProductDetailsAsync(params) { _, details ->
   val product = details.firstOrNull() ?: return@queryProductDetailsAsync
   val offer = product.subscriptionOfferDetails?.firstOrNull { it.offerId == BuildConfig.PLAY_TRIAL_OFFER_ID }
    ?: product.subscriptionOfferDetails?.firstOrNull { it.basePlanId == BuildConfig.PLAY_BASE_PLAN_ID }
    ?: product.subscriptionOfferDetails?.firstOrNull() ?: return@queryProductDetailsAsync
   val flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(
    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product)
     .setOfferToken(offer.offerToken).build())).build()
   runOnUiThread { billing.launchBillingFlow(this, flow) }
  }
 }
 override fun onResume() { super.onResume(); queryPurchases() }
 @Deprecated("Deprecated in Java") override fun onBackPressed() { if (web.canGoBack()) web.goBack() else super.onBackPressed() }
}
