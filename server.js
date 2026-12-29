const express = require('express');
const app = express();

app.use(express.json());

const MONOBANK_TOKEN = process.env.MONOBANK_BOT_TOKEN; // Your Monobank token
const chatId = process.env.CHAT_ID; // The chat ID of the recipient
const telegramToken = process.env.TELEGRAM_BOT_TOKEN; // Your bot's token obtained from BotFather on Telegram

// Construct the Telegram API URL for sending a message
const url = `https://api.telegram.org/bot${telegramToken}/sendMessage`;
const configuredDailyLimit = process.env.DAILY_LIMIT_UAH;
const DAILY_LIMIT_UAH = configuredDailyLimit ? Number(configuredDailyLimit) : 625;
if (!Number.isFinite(DAILY_LIMIT_UAH) || DAILY_LIMIT_UAH < 0) {
    throw new Error('DAILY_LIMIT_UAH must be a non-negative number.');
}
let latestPageDailyLimit = null;

// Your custom function that does a calculation
async function performFunction() {
    try {
        const account = process.env.ALLOWED_ACCOUNT;
        const fromDate = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000); // Start of today
        const toDate = Math.floor(new Date().getTime() / 1000); // Current date
        const monobankUrl = `https://api.monobank.ua/personal/statement/${account}/${fromDate}/${toDate}`;

        const response = await fetch(monobankUrl, {
            method: 'GET',
            headers: {
                'X-Token': MONOBANK_TOKEN
            }
        });

        if (!response.ok) {
            throw new Error(`Error fetching Monobank data: ${response.status} ${response.statusText}`);
        }

        const transactions = await response.json();

        // Variables for accumulating transaction data
        let total = 0;
        let transactionDetails = [];
        const localTime = new Date().toLocaleTimeString('en-US', {
            timeZone: 'Europe/Kiev', // Set the time zone
            hour12: false // Optional: use 24-hour format (set to true for 12-hour format)
        });

        transactions.forEach(item => {
            const amountUAH = item.amount / 100; // Convert the amount to UAH

            // Only process negative amounts (expenses)
            if (item.amount < 0) {
                console.log(`Transaction description: ${item.description}, Amount: ${amountUAH} UAH`);

                // Sum the negative amounts
                total += item.amount;

                // Accumulate descriptions and amounts
                if (item.description) {
                    transactionDetails.push(`${item.description}: ${amountUAH.toFixed(2)} UAH`);
                }
            }
        });

        const totalUAH = Math.abs(total) / 100; // Convert total to UAH
        const dailyLimit = latestPageDailyLimit ? latestPageDailyLimit.amount : DAILY_LIMIT_UAH;
        const overToday = Math.max(0, Math.round((totalUAH - dailyLimit) * 100) / 100);
        const tomorrowLimit = latestPageDailyLimit && Number.isFinite(latestPageDailyLimit.tomorrowLimit)
            ? latestPageDailyLimit.tomorrowLimit
            : Math.max(0, dailyLimit - overToday);
        const spendingStatus = overToday > 0
            ? `Over today's limit by ${overToday.toFixed(2)} UAH.`
            : `Under today's limit by ${Math.max(0, dailyLimit - totalUAH).toFixed(2)} UAH.`;
        const dailySummary = `Spent today / today's limit: ${totalUAH.toFixed(2)} / ${dailyLimit.toFixed(2)} UAH.\n${spendingStatus}\nTomorrow's limit: ${tomorrowLimit.toFixed(2)} UAH.`;
        console.log('Total amount from all transactions today:', totalUAH.toFixed(2), 'UAH');

        // Prepare the detailed transaction list for Telegram message
        const transactionText = transactionDetails.length > 0 ? transactionDetails.join('\n') : 'No transactions found.';

        // Send Telegram message
        const telegramResponse = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                chat_id: chatId,
                text: `Today's total expenses are ${totalUAH.toFixed(2)} UAH. 
Date and time: ${localTime}. 
Transaction details: ${transactionText}

${dailySummary}`
            })
        });

        const data = await telegramResponse.json();
        if (data.ok) {
            console.log('Message sent:', data.result.text);
        } else {
            console.error('Telegram API Error:', data.description);
        }

    } catch (error) {
        console.error('Error fetching Monobank data:', error.message);
    }
}

async function fetchAccountTwo() {
    try {
        const accountTwo = process.env.ALLOWED_ACCOUNT_TWO; // Your second account ID
        // const fromDate = Math.floor(new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime() / 1000); // Start of the month
        const fromDate = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000); // Start of today

        const toDate = Math.floor(new Date().getTime() / 1000); // Current date
        const monobankUrl = `https://api.monobank.ua/personal/statement/${accountTwo}/${fromDate}/${toDate}`;

        const response = await fetch(monobankUrl, {
            method: 'GET',
            headers: {
                'X-Token': MONOBANK_TOKEN
            }
        });

        if (!response.ok) {
            throw new Error(`Error fetching Monobank data: ${response.status} ${response.statusText}`);
        }

        const transactions = await response.json();
        console.log("--------------------------------------");

        // Variables for accumulating transaction data
        let total = 0;
        let transactionDetails = [];
        const localTime = new Date().toLocaleTimeString('en-US', {
            timeZone: 'Europe/Kiev', // Set the time zone
            hour12: false // Optional: use 24-hour format (set to true for 12-hour format)
        });

        transactions.forEach(item => {
            const amountUAH = item.amount / 100; // Convert the amount to UAH

            // Only process positive amounts
            if (item.amount > 0) {
                console.log(`Transaction description: ${item.description}, Amount: ${amountUAH} UAH`);

                // Sum the positive amounts
                total += item.amount;

                // Accumulate descriptions and amounts
                if (item.description) {
                    transactionDetails.push(`${item.description}: ${amountUAH.toFixed(2)} UAH`);
                }
            }
        });
        console.log("--------------------------------------transactionDetails--------------------------------------");
        console.log(transactionDetails);
        // If there are no new transactions, do not send a message
        if (transactionDetails.length === 0) {
            console.log('No new transactions for account two. Skipping Telegram message.');
            return;
        }

        const totalUAH = total / 100; // Convert total to UAH
        console.log('Total amount for account two transactions:', totalUAH.toFixed(2), 'UAH');

        // Prepare the detailed transaction list for Telegram message
        const transactionText = transactionDetails.join('\n');

        // Send Telegram message
        const telegramResponse = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                chat_id: chatId,
                text: `Total expenses for account two are ${totalUAH.toFixed(2)} UAH. Transaction details: ${transactionText}`
            })
        });

        const data = await telegramResponse.json();
        if (data.ok) {
            console.log('Message sent:', data.result.text);
        } else {
            console.error('Telegram API Error:', data.description);
        }

    } catch (error) {
        console.error('Error fetching Monobank data:', error.message);
    }
}

let isProcessing = false;

app.post('/daily-limit', (req, res) => {
    const expectedToken = process.env.DAILY_SUMMARY_TOKEN;
    if (!expectedToken) {
        return res.status(503).json({error: 'DAILY_SUMMARY_TOKEN is not configured.'});
    }
    if (req.get('X-Daily-Summary-Token') !== expectedToken) {
        return res.sendStatus(401);
    }

    const amount = req.body && req.body.dailyLimit;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 10000000) {
        return res.status(400).json({error: 'Daily limit must be a non-negative UAH amount.'});
    }

    const tomorrowLimit = req.body && req.body.tomorrowLimit;
    if (tomorrowLimit !== undefined && (typeof tomorrowLimit !== 'number' || !Number.isFinite(tomorrowLimit) || tomorrowLimit < 0 || tomorrowLimit > 10000000)) {
        return res.status(400).json({error: 'Tomorrow limit must be a non-negative UAH amount.'});
    }

    latestPageDailyLimit = {
        amount:Math.round(amount * 100) / 100,
        tomorrowLimit: tomorrowLimit === undefined ? null : Math.round(tomorrowLimit * 100) / 100,
        updatedAt:Date.now()
    };
    return res.sendStatus(204);
});

app.get('/daily-limit-status', (req, res) => {
    const expectedToken = process.env.DAILY_SUMMARY_TOKEN;
    if (!expectedToken) {
        return res.status(503).json({error: 'DAILY_SUMMARY_TOKEN is not configured.'});
    }
    if (req.get('X-Daily-Summary-Token') !== expectedToken) {
        return res.sendStatus(401);
    }
    if (!latestPageDailyLimit) {
        return res.status(404).json({error: 'No daily limit has been synced.'});
    }
    return res.json(latestPageDailyLimit);
});

app.post('/webhook', async (req, res) => {
    if (isProcessing) {
        console.log('Already processing, ignoring duplicate webhook');
        return res.sendStatus(200);
    }

    isProcessing = true;
    console.log('Received webhook:', req.body);

    await performFunction(); // Call your async function
    await fetchAccountTwo(); // Call the second async function
    isProcessing = false; // Reset flag after processing
    res.sendStatus(200);
});



const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
