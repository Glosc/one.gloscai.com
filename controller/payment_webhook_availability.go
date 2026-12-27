package controller

import (
	"math"
	"strings"

	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
)

func isPaymentComplianceConfirmed() bool {
	return operation_setting.IsPaymentComplianceConfirmed()
}

func isStripeTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	return strings.TrimSpace(setting.StripeApiSecret) != "" &&
		strings.TrimSpace(setting.StripeWebhookSecret) != "" &&
		strings.TrimSpace(setting.StripePriceId) != ""
}

func isStripeWebhookConfigured() bool {
	return strings.TrimSpace(setting.StripeWebhookSecret) != ""
}

func isStripeWebhookEnabled() bool {
	return isStripeTopUpEnabled()
}

func isCreemTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	products := strings.TrimSpace(setting.CreemProducts)
	return strings.TrimSpace(setting.CreemApiKey) != "" &&
		products != "" &&
		products != "[]"
}

func isCreemWebhookConfigured() bool {
	return strings.TrimSpace(setting.CreemWebhookSecret) != ""
}

func isCreemWebhookEnabled() bool {
	return isCreemTopUpEnabled() && isCreemWebhookConfigured()
}

func isWaffoTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	if !setting.WaffoEnabled {
		return false
	}

	return isWaffoWebhookConfigured()
}

func isWaffoWebhookConfigured() bool {
	if setting.WaffoSandbox {
		return strings.TrimSpace(setting.WaffoSandboxApiKey) != "" &&
			strings.TrimSpace(setting.WaffoSandboxPrivateKey) != "" &&
			strings.TrimSpace(setting.WaffoSandboxPublicCert) != ""
	}

	return strings.TrimSpace(setting.WaffoApiKey) != "" &&
		strings.TrimSpace(setting.WaffoPrivateKey) != "" &&
		strings.TrimSpace(setting.WaffoPublicCert) != ""
}

func isWaffoWebhookEnabled() bool {
	return isWaffoTopUpEnabled()
}

func isWaffoPancakeTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	// Presence-of-credentials = enabled. Webhook public keys ship inside
	// the SDK; mode (test/prod) is read from each event.
	return strings.TrimSpace(setting.WaffoPancakeMerchantID) != "" &&
		strings.TrimSpace(setting.WaffoPancakePrivateKey) != "" &&
		strings.TrimSpace(setting.WaffoPancakeProductID) != ""
}

func isWaffoPancakeWebhookConfigured() bool {
	return isWaffoPancakeTopUpEnabled()
}

func isWaffoPancakeWebhookEnabled() bool {
	return isWaffoPancakeTopUpEnabled()
}

func isEpayTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	return isEpayWebhookConfigured() && len(operation_setting.PayMethods) > 0
}

func isEpayWebhookConfigured() bool {
	if strings.TrimSpace(operation_setting.PayAddress) == "" || strings.TrimSpace(operation_setting.EpayId) == "" {
		return false
	}
	if paymentSetting := operation_setting.GetPaymentSetting(); paymentSetting.EpaySignType == operation_setting.EpaySignTypeRSA {
		return strings.TrimSpace(paymentSetting.EpayMerchantPrivateKey) != "" &&
			strings.TrimSpace(paymentSetting.EpayPlatformPublicKey) != ""
	}
	return strings.TrimSpace(operation_setting.EpayKey) != ""
}

func isEpayWebhookEnabled() bool {
	return isEpayTopUpEnabled()
}

func isLinuxDOCreditTopUpEnabled() bool {
	return isPaymentComplianceConfirmed() &&
		setting.LinuxDOCreditEnabled &&
		isLinuxDOCreditWebhookConfigured()
}

func isLinuxDOCreditWebhookConfigured() bool {
	if _, err := linuxDOCreditPaymentURL(); err != nil {
		return false
	}
	return strings.TrimSpace(setting.LinuxDOCreditClientID) != "" &&
		strings.TrimSpace(setting.LinuxDOCreditSecret) != "" &&
		!math.IsNaN(setting.LinuxDOCreditUnitPrice) &&
		!math.IsInf(setting.LinuxDOCreditUnitPrice, 0) &&
		setting.LinuxDOCreditUnitPrice > 0 &&
		setting.LinuxDOCreditUnitPrice <= 1000000 &&
		setting.LinuxDOCreditMinTopUp > 0 &&
		setting.LinuxDOCreditMinTopUp <= linuxDOCreditMaxTopUp &&
		hasPaymentNotifyAddress("")
}

func isLinuxDOCreditWebhookEnabled() bool {
	return isLinuxDOCreditTopUpEnabled()
}

func hasPaymentNotifyAddress(customNotifyUrl string) bool {
	return strings.TrimSpace(customNotifyUrl) != "" || strings.TrimSpace(service.GetCallbackAddress()) != ""
}

func isAlipayTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	return setting.AlipayEnabled && isAlipayWebhookConfigured()
}

func isAlipayWebhookConfigured() bool {
	return strings.TrimSpace(setting.AlipayAppId) != "" &&
		strings.TrimSpace(setting.AlipayPrivateKey) != "" &&
		strings.TrimSpace(setting.AlipayPublicKey) != "" &&
		hasPaymentNotifyAddress(setting.AlipayNotifyUrl)
}

func isAlipayWebhookEnabled() bool {
	return isAlipayTopUpEnabled()
}

func isWeChatPayTopUpEnabled() bool {
	if !isPaymentComplianceConfirmed() {
		return false
	}
	return setting.WeChatPayEnabled && isWeChatPayWebhookConfigured()
}

func isWeChatPayWebhookConfigured() bool {
	return strings.TrimSpace(setting.WeChatPayAppId) != "" &&
		strings.TrimSpace(setting.WeChatPayMchId) != "" &&
		strings.TrimSpace(setting.WeChatPayApiV3Key) != "" &&
		strings.TrimSpace(setting.WeChatPayMerchantSerialNo) != "" &&
		strings.TrimSpace(setting.WeChatPayMerchantPrivateKey) != "" &&
		strings.TrimSpace(setting.WeChatPayPlatformPublicKey) != "" &&
		hasPaymentNotifyAddress(setting.WeChatPayNotifyUrl)
}

func isWeChatPayWebhookEnabled() bool {
	return isWeChatPayTopUpEnabled()
}
