'use strict';

// =====================================================
// COSMOTE / Payzy SoftPOS configuration
// =====================================================

const PACKAGE_NAME = 'com.mellongroup.cosmotepos.debug';
const URI_PREFIX = 'cosmotepaytxn/';
const APP_ID = 'WEB_INTENT';
const CALLBACK_URL = 'https://fritzalas.github.io/App2AppWebApp/result';

// =====================================================
// Input fields and transaction logs
// =====================================================

function getElement(id) {
    return document.getElementById(id);
}

function getInputValue(id) {
    return getElement(id).value.trim();
}

function updateUID() {
    getElement('uid').value = crypto.randomUUID();
}

function appendLog(message) {
    const logs = getElement('logs');
    logs.textContent += message + '\n';
    logs.scrollTop = logs.scrollHeight;
}

function requireField(id) {
    const value = getInputValue(id);

    if (!value) {
        getElement(id).focus();
        throw new Error('Please enter ' + id);
    }

    return value;
}

function getAmount() {
    const amount = requireField('amount');

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        throw new Error('Enter a positive amount');
    }

    return amount;
}

// =====================================================
// AADE V2 test provider data (not production-signed)
// =====================================================

function createTestProviderDataV2() {
    const providerData = {
        providerId: '000',
        epwnymia_paroxoy: 'Mellon Technologies',
        signature: '3046022100DC4350AD0ABB451701C9592D07A06EA7FB3DB021786BA72755E41D9452562833022100CE112AF4252C606862F2CB9FC1AC86FD47D2CC94DFFFFAF6CCD2FD699705E323',
        uid: 'D4F6A5F5C6123658F78369E5191ED5C9D73CB7AC',
        mark: '400013293980417',
        signatureTimestamp: '20231114100000',
        netAmount: '100',
        vatAmount: '24',
        totalAmount: '124',
        paidAmount: '124',
        tid: getInputValue('tid') || '01234567'
    };

    return JSON.stringify(providerData);
}

// =====================================================
// Sale V2: Standard, Card and IRIS
// =====================================================

function buildSaleRequest(uid, paymentType = null) {
    const parameters = {
        Amount: getAmount(),
        CurrencyCode: requireField('currency'),
        TxnType: 0,
        uid: uid,
        CashbackAmount: 0,
        TipAmount: getInputValue('tip'),
        Installments: getInputValue('installments'),
        CustomerEmail: getInputValue('email'),
        CustomerPhone: getInputValue('phone'),
        PreLoadTransaction: false,
        PreloadExpiration: 0,
        isTaxFree: false,
        ProviderData: createTestProviderDataV2()
    };

    // Standard Sale does not send PaymentType.
    // Card = 0, IRIS = 1.
    if (paymentType !== null) {
        parameters.PaymentType = paymentType;
    }

    return parameters;
}

// =====================================================
// Void V2
// =====================================================

function buildVoidRequest(uid) {
    return {
        TxnType: 10,
        OriginalIdentifier: requireField('originalUid'),
        CustomerEmail: getInputValue('email'),
        CustomerPhone: getInputValue('phone'),
        uid: uid
    };
}

// =====================================================
// Refund V2
// =====================================================

function buildRefundRequest(uid) {
    return {
        Amount: getAmount(),
        CurrencyCode: requireField('currency'),
        TxnType: 1,
        uid: uid,
        Installments: getInputValue('installments'),
        CustomerEmail: getInputValue('email'),
        CustomerPhone: getInputValue('phone'),
        InitialTransaction: getInputValue('initialTransaction'),
        ProviderData: createTestProviderDataV2()
    };
}

// =====================================================
// Transaction Status V2
// =====================================================

function buildTransactionStatusRequest(uid) {
    return {
        TxnType: 11,
        uid: uid,
        voucher: requireField('originalUid'),
        tid: getInputValue('tid')
    };
}

// =====================================================
// Get TID V2
// =====================================================

function buildGetTidRequest() {
    const parameters = {
        TxnType: 12
    };

    const active = getInputValue('active');

    // Not Sent: omit Active and all conditional fields.
    if (active) {
        parameters.Active = active;
    }

    // Active=false requires three additional parameters.
    if (active === 'false') {
        parameters.OrderID = requireField('orderId');
        parameters.SchemeType = getInputValue('schemeType');
        parameters.redirectURL = requireField('redirectUrl');
    }

    return parameters;
}

// =====================================================
// Build Android browser intent
// =====================================================

function buildIntent(parameters) {
    // Keep the existing nested intent encoding for compatibility.
    const suffix =
        '://result#Intent;' +
        'scheme=https;' +
        'action=android.intent.action.VIEW;' +
        `package=${PACKAGE_NAME};` +
        'end';

    const requestParameters = {
        ...parameters,
        appId: APP_ID
    };

    const query = Object.entries(requestParameters)
        .map(([key, value]) => `${key}=${value}`)
        .join('&');

    const request =
        'request/v2?' + query +
        '&callback=' + encodeURIComponent(CALLBACK_URL);

    const encodedRequest = encodeURIComponent(request + '&' + suffix);
    const intent = 'intent://' + URI_PREFIX + encodedRequest + suffix;

    return {
        request: request,
        intent: intent
    };
}

// =====================================================
// Select transaction and launch SoftPOS
// =====================================================

function sendTransaction(action) {
    try {
        const uid = getInputValue('uid') || crypto.randomUUID();
        let parameters;

        switch (action) {
            case 'sale':
                parameters = buildSaleRequest(uid);
                break;

            case 'card':
                parameters = buildSaleRequest(uid, 0);
                break;

            case 'iris':
                parameters = buildSaleRequest(uid, 1);
                break;

            case 'void':
                parameters = buildVoidRequest(uid);
                break;

            case 'refund':
                parameters = buildRefundRequest(uid);
                break;

            case 'status':
                parameters = buildTransactionStatusRequest(uid);
                break;

            case 'tid':
                parameters = buildGetTidRequest();
                break;

            default:
                throw new Error('Unknown action');
        }

        const { request, intent } = buildIntent(parameters);

        appendLog(action.toUpperCase() + ' V2\n' + request + '\n' + intent + '\n');

        // Prepare a new UID for the next transaction.
        if (action !== 'tid') {
            updateUID();
        }

        window.location.href = intent;
    } catch (error) {
        appendLog('Error: ' + error.message);
        alert(error.message);
    }
}

// =====================================================
// Event listeners and initial setup
// =====================================================

getElement('active').addEventListener('change', function () {
    const active = getInputValue('active');
    getElement('extra').hidden = active !== 'false';
});

getElement('clear').addEventListener('click', function () {
    getElement('logs').textContent = '';
});

const transactionButtons = document.querySelectorAll('[data-action]');

transactionButtons.forEach(function (button) {
    button.addEventListener('click', function () {
        sendTransaction(button.dataset.action);
    });
});

updateUID();