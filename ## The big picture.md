## The big picture

```
        Student ──pays course fee──►  RIVAN  ──pays for each certificate──►  Institute
         (money IN)                                                         (money OUT)
        "Student fees" tab                                  "Vouchers & payables", "Payout requests"
```

The Institute ledger, Day book and Payout report are views of the money going out. They show the same payments in different layouts.

## Money coming IN: Student fees tab

Each student has a fee account: total fees, paid and pending.

**Example:**
- Anita's Basic Life Support course costs ₹10,000.
- She pays ₹4,000 now. You click **Receive payment**, choose a mode (UPI, cash and so on), a date and a reference.
- The tab shows Paid ₹4,000, Pending ₹6,000 and "Partially paid". A receipt is created for her.
- Next month she pays ₹6,000. That is a second receipt, and the status becomes "Paid".

## Money going OUT: two ways

### 1. Vouchers & payables (the voucher flow)
A voucher is one accounting entry. When a certificate is **issued**, the system creates a *payable*. This is the amount Rivan owes the institute for that certificate, at the locked rate.

**Example, ₹500 per certificate:**
1. Anita's certificate is issued. Voucher `V-0001` "Certificate Payable ₹500" appears as **Pending Finance Approval**.
2. Finance clicks **Approve**, so the status is Approved.
3. Finance clicks **Pay**, picks NEFT, enters the bank reference and optionally a 10% TDS (tax deducted at source). The system posts a **Settlement** voucher: ₹500 gross, ₹50 TDS, ₹450 net paid. The payable becomes **Paid**.
4. If the certificate is later cancelled, a **Reversal** voucher is posted. Vouchers are never edited or deleted. Corrections are new entries.

### 2. Payout requests (the pro-forma flow)
Here the institute asks to be paid.

**Example:**
1. An institute with 3 approved certificates raises a pro-forma, total ₹1,500. It can only list learners whose certificates are approved.
2. Admin or finance records **Pay to institute** for ₹500 first. The status is "Partially paid", paid ₹500, pending ₹1,000. A receipt is created.
3. Later they pay ₹1,000, and the status becomes "Paid".

Each payment also posts a Settlement voucher, so it appears in the ledger and Day book below.

## The three "view" tabs

| Tab | What it answers | Example |
|---|---|---|
| **Institute ledger** | "What do we still owe (has to pay) this one institute?" | Lotus Institute: credits ₹1,500 (payables), debits ₹650 (payments), balance ₹850 still owed. |
| **Day book** | "What happened on which day, for all institutes?" | 17 Dec: V-0002 Settlement ₹50, V-0001 Settlement ₹100. Filter by dates or type. |
| **Payout report** | "How are all institutes doing, side by side?" | One row per institute: payables raised, settled, TDS withheld, reversals, outstanding. Plus a chart. |

## Who does what
- **Finance** can approve vouchers, pay, post adjustments and export.
- **Admin** can view, export and pay.
- **Institute** sees only its own data and can raise pro-formas.

## Known catch in this POC
There are two separate payout routes, the voucher flow and the pro-forma flow. They both reduce what is owed, but nothing links a pro-forma to specific payable vouchers. An institute's ledger balance can therefore go below zero if a pro-forma is paid before the certificates are issued.


Each flow starts at a different point in the certificate's life.

**Certificate steps:** request created → admin approves → institute approves ("Approved for Issue") → admin issues ("Issued").

**Voucher flow: automatic, at issue**
- It starts the moment the admin clicks **Issue**. The system creates the payable voucher on its own, with the rate locked ([store.js:355](js/core/store.js#L355)).
- Nobody has to raise anything. Finance then approves and pays that voucher.
- Use it for the normal, certificate-by-certificate payment.

**Pro-forma flow: manual, from approval onward**
- It can start once a certificate is **Approved for Issue**, which is before it is issued. An institute (or admin) raises a pro-forma by choice, to ask for payment for several learners at once.
- Admin or finance then pays it in full or in parts.
- Use it when the institute wants a bulk or advance payout.

**Example timeline**

| Day | Event | Flow |
|---|---|---|
| 1 | Both approvals are done on Anita's certificate | Pro-forma can be raised now |
| 2 | Institute raises a pro-forma for Anita and two others, ₹1,500 | Pro-forma |
| 3 | Admin pays ₹500 against it | Pro-forma |
| 5 | Admin issues Anita's certificate, so payable voucher ₹500 is created | Voucher |
| 6 | Finance approves and pays that voucher | Voucher |

Anita's certificate is then paid twice, once through each route, because the two flows don't know about each other. That is the gap I mentioned earlier.

If you want, I can make them work together. One way is to let a pro-forma payment settle the certificate's payable voucher instead of posting a separate entry. Do you want that?