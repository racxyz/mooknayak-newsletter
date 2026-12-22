# द मूकनायक न्यूज़लेटर डैशबोर्ड

`index.html` GitHub Pages पर चलता है। Kit की API Key और पासवर्ड Google Apps Script में रहते हैं।

**इस रिपॉज़िटरी में कभी न डालें:** API Key, पासवर्ड या सब्सक्राइबर की सूची। यह सब सार्वजनिक हो जाएगा।

## 1. Kit
1. kit.com पर मुफ़्त खाता बनाएँ।
2. Settings > Email में अपने डोमेन का पता जोड़कर डोमेन सत्यापित करें।
3. सब्सक्राइबर की CSV डालें। हिस्सों में भेजना हो तो डालते समय टैग लगाएँ।
4. डेवलपर सेटिंग्स से **V4 API Key** बनाएँ।

## 2. Google Apps Script
1. script.google.com पर नया प्रोजेक्ट बनाएँ और `backend/Code.gs` का पूरा कोड डालें।
2. Project Settings > Script Properties में जोड़ें:

| नाम | मान |
|---|---|
| `KIT_API_KEY` | Kit की Key |
| `ADMIN_PASSWORD` | कम से कम 12 अक्षर, कहीं और इस्तेमाल न किया हुआ |
| `EDITOR_PASSWORD` | वैकल्पिक: अंक बना सकता है, सबको भेज नहीं सकता |
| `TEST_EMAILS` | वैकल्पिक: टेस्ट पाने वाले और पते, कॉमा से अलग |

3. एडिटर में `setup` चुनकर Run करें और अनुमति दें। नीचे लॉग में हर लाइन "ठीक" दिखनी चाहिए।
4. Deploy > New deployment > Web app: Execute as **Me**, Who has access **Anyone**।
5. `/exec` पर खत्म होने वाला लिंक कॉपी करें।

"Anyone" इसलिए, ताकि GitHub का पेज सर्वर से बात कर सके। पासवर्ड के बिना सर्वर कोई काम नहीं करता।

## 3. GitHub Pages
1. github.com पर नई **Public** रिपॉज़िटरी बनाएँ और इस फ़ोल्डर की सारी फ़ाइलें अपलोड करें।
2. `config.js` खोलकर `/exec` वाला लिंक कोट के बीच डालें और Commit करें।
3. Settings > Pages में Deploy from a branch, `main`, `/ (root)` चुनकर Save करें।
4. कुछ मिनट में आपका लिंक बनेगा: `https://racxyz.github.io/mooknayak-newsletter/`

## अपनी फोटो लगाना
फोटो `images` फ़ोल्डर में अपलोड करें। उसका लिंक होगा `https://racxyz.github.io/mooknayak-newsletter/images/photo.jpg`। इसे डैशबोर्ड के "फोटो या पोस्टर" हिस्से में डालें।

## बाद में Code.gs बदलें तो
Deploy > Manage deployments > Edit > Version: **New version** > Deploy। इससे लिंक वही रहता है।

## पासवर्ड बदलना
Script Properties में बदलें। पहले से लॉगिन लोग आखिरी इस्तेमाल के 6 घंटे बाद तक अंदर रह सकते हैं।
