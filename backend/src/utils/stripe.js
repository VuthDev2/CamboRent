const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

/**
 * Creates a connected account for a vendor.
 */
exports.createVendorAccount = async (email) => {
  const account = await stripe.accounts.create({
    type: 'express',
    email: email,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
  });
  return account.id;
};

/**
 * Generates an onboarding link for the vendor to fill out their bank details and KYC on Stripe.
 */
exports.createAccountLink = async (accountId, returnUrl, refreshUrl) => {
  const accountLink = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: refreshUrl,
    return_url: returnUrl,
    type: 'account_onboarding',
  });
  return accountLink.url;
};

/**
 * Process a split payment (Customer -> Platform -> Vendor).
 * Known as "Destination Charge" in Stripe Connect.
 */
exports.createDestinationCharge = async (amountUsd, vendorAccountId, platformFeePercentage) => {
  const amountCents = Math.round(amountUsd * 100);
  const feeCents = Math.round(amountCents * (platformFeePercentage / 100));

  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: 'usd',
    // In production, you would pass the customer's payment method ID
    // payment_method: paymentMethodId,
    // confirm: true,
    application_fee_amount: feeCents,
    transfer_data: {
      destination: vendorAccountId,
    },
  });

  return paymentIntent;
};
