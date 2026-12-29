# iPhone Shortcut setup (M0)

Not yet tried on a real iPhone. Action names can differ slightly between iOS versions.

1. Open **Shortcuts**, tap **+**, and name it **IDSnip**.
2. Open the shortcut's details (the **i** button) and turn on **Show in Share Sheet**.
3. In the "Receive ... from Share Sheet" block that appears, leave only **Images** ticked.
4. Add **Convert Image**. Set it to **JPEG**, quality to the maximum, and **Preserve Metadata** off.
5. Add **Copy to Clipboard**. Its input should be the converted image.
6. Add **Open URLs** with `https://<your-site>.pages.dev/import?source=shortcut`.

To use it: Photos → a photo → Share → **IDSnip** → tap **Paste photo** → allow the paste.

If a step doesn't match what you see, write down what the phone shows instead.
