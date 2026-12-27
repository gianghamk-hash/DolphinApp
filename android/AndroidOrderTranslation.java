package com.dolphin.cruise;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.webkit.WebView;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.nl.languageid.LanguageIdentification;
import com.google.mlkit.nl.languageid.LanguageIdentifier;
import com.google.mlkit.nl.translate.TranslateRemoteModel;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** On-device translation for trusted Dolphin pages, with opt-in Wi-Fi model downloads. */
final class AndroidOrderTranslation implements AutoCloseable {
    private static final String ORIGIN = "https://dolphinfb.store";
    private static final String BRIDGE = "DolphinMLKit";
    private static final String TARGET = "vi";
    private static final Set<String> SOURCES = new HashSet<>(Arrays.asList("en", "ko", "hi", "ja", "es", "fr", "zh", "th", "ru"));
    private static final List<String> DOWNLOADS = Arrays.asList(TARGET, "ko", "hi", "ja", "es", "fr", "zh", "th", "ru");
    private static final int MAX_NOTES = 10;
    private static final int MAX_NOTE_LENGTH = 2000;
    private static final int MAX_MESSAGE_LENGTH = 125000;

    private final Context appContext;
    private final Set<Translator> active = new HashSet<>();
    private LanguageIdentifier identifier;
    private boolean closed;
    private boolean preparing;
    private int activeBatches;

    private AndroidOrderTranslation(Context context) {
        appContext = context.getApplicationContext();
    }

    static AndroidOrderTranslation attach(Context context, WebView webView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return null;
        AndroidOrderTranslation handler = new AndroidOrderTranslation(context);
        WebViewCompat.addWebMessageListener(webView, BRIDGE, Collections.singleton(ORIGIN),
            (view, message, sourceOrigin, isMainFrame, reply) -> {
                // Outlet pages can be same-origin iframes of the staff hub.
                if (message.getType() == WebMessageCompat.TYPE_STRING && "https".equals(sourceOrigin.getScheme())
                        && "dolphinfb.store".equals(sourceOrigin.getHost())
                        && (sourceOrigin.getPort() == -1 || sourceOrigin.getPort() == 443)) {
                    handler.receive(message.getData(), reply);
                }
            });
        return handler;
    }

    private interface Result {
        void send(String status, Object payload);
    }

    private void receive(String data, JavaScriptReplyProxy reply) {
        if (closed || data == null || data.length() > MAX_MESSAGE_LENGTH) return;
        int id = 0;
        try {
            JSONObject request = new JSONObject(data);
            id = request.optInt("id", 0);
            if (id <= 0) return;
            final int messageId = id;
            Result respond = (status, value) -> send(reply, messageId, status, value);
            switch (request.optString("operation")) {
                case "models":
                    modelStatus(respond);
                    break;
                case "prepare":
                    prepare(respond);
                    break;
                case "translate":
                    translate(request.optJSONArray("notes"), respond);
                    break;
                default:
                    respond.send("invalid", null);
            }
        } catch (JSONException | RuntimeException error) {
            if (id > 0) send(reply, id, "unavailable", null);
        }
    }

    private void send(JavaScriptReplyProxy reply, int id, String status, Object payload) {
        if (closed) return;
        try {
            JSONObject result = new JSONObject();
            result.put("id", id);
            result.put("status", status);
            if (payload != null) result.put("payload", payload);
            reply.postMessage(result.toString());
        } catch (JSONException | RuntimeException ignored) {
            // A navigating frame can disappear while the model is working.
        }
    }

    private static Set<String> downloadedLanguages(Set<TranslateRemoteModel> models) {
        Set<String> languages = new HashSet<>();
        languages.add("en"); // ML Kit ships the English model.
        for (TranslateRemoteModel model : models) languages.add(model.getLanguage());
        return languages;
    }

    private void modelStatus(Result respond) {
        RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel.class)
            .addOnSuccessListener(models -> {
                Set<String> languages = downloadedLanguages(models);
                JSONArray ready = new JSONArray();
                if (languages.contains(TARGET)) {
                    for (String language : SOURCES) if (languages.contains(language)) ready.put(language);
                }
                respond.send("ok", ready);
            })
            .addOnFailureListener(error -> respond.send("unavailable", null));
    }

    private boolean onWifi() {
        ConnectivityManager manager = appContext.getSystemService(ConnectivityManager.class);
        if (manager == null) return false;
        NetworkCapabilities caps = manager.getNetworkCapabilities(manager.getActiveNetwork());
        return caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
    }

    private void prepare(Result respond) {
        if (preparing) {
            respond.send("busy", null);
            return;
        }
        if (!onWifi()) {
            respond.send("wifi", null);
            return;
        }
        preparing = true;
        try {
            loadForPreparation(respond);
        } catch (RuntimeException error) {
            preparing = false;
            respond.send("unavailable", null);
        }
    }

    private void loadForPreparation(Result respond) {
        RemoteModelManager manager = RemoteModelManager.getInstance();
        manager.getDownloadedModels(TranslateRemoteModel.class)
            .addOnSuccessListener(models -> {
                Set<String> downloaded = downloadedLanguages(models);
                Result finished = (status, payload) -> {
                    preparing = false;
                    if ("ok".equals(status)) modelStatus(respond);
                    else respond.send(status, payload);
                };
                downloadNext(manager, downloaded, 0, finished);
            })
            .addOnFailureListener(error -> {
                preparing = false;
                respond.send("unavailable", null);
            });
    }

    private void downloadNext(RemoteModelManager manager, Set<String> downloaded, int start, Result finished) {
        if (closed) return;
        int index = start;
        while (index < DOWNLOADS.size() && downloaded.contains(DOWNLOADS.get(index))) index++;
        if (index == DOWNLOADS.size()) {
            finished.send("ok", null);
            return;
        }
        if (!onWifi()) {
            finished.send("wifi", null);
            return;
        }
        String language = DOWNLOADS.get(index);
        final int next = index + 1;
        TranslateRemoteModel model = new TranslateRemoteModel.Builder(language).build();
        manager.download(model, new DownloadConditions.Builder().requireWifi().build())
            .addOnSuccessListener(ignored -> downloadNext(manager, downloaded, next, finished))
            .addOnFailureListener(error -> finished.send("unavailable", null));
    }

    private void translate(JSONArray input, Result respond) throws JSONException {
        if (input == null || input.length() == 0 || input.length() > MAX_NOTES) {
            respond.send("invalid", null);
            return;
        }
        List<String> notes = new ArrayList<>(input.length());
        for (int i = 0; i < input.length(); i++) {
            if (!(input.get(i) instanceof String)) {
                respond.send("invalid", null);
                return;
            }
            String note = input.getString(i);
            if (note.trim().isEmpty() || note.length() > MAX_NOTE_LENGTH) {
                respond.send("invalid", null);
                return;
            }
            notes.add(note);
        }
        if (activeBatches >= 2) {
            respond.send("busy", null);
            return;
        }
        if (identifier == null) identifier = LanguageIdentification.getClient();
        activeBatches++;
        Result finished = (status, payload) -> {
            activeBatches--;
            respond.send(status, payload);
        };
        try {
            RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel.class)
                .addOnSuccessListener(models -> translateNext(notes, downloadedLanguages(models), new JSONArray(), finished))
                .addOnFailureListener(error -> finished.send("unavailable", null));
        } catch (RuntimeException error) {
            finished.send("unavailable", null);
        }
    }

    private void translateNext(List<String> notes, Set<String> downloaded, JSONArray results, Result finished) {
        if (closed) return;
        int index = results.length();
        if (index == notes.size()) {
            finished.send("ok", results);
            return;
        }
        String note = notes.get(index);
        Result item = (status, payload) -> {
            JSONObject result = new JSONObject();
            try {
                result.put("id", index);
                result.put("status", status);
                if (payload != null) result.put("text", payload);
            } catch (JSONException ignored) {
                finished.send("unavailable", null);
                return;
            }
            results.put(result);
            translateNext(notes, downloaded, results, finished);
        };
        identifier.identifyLanguage(note)
            .addOnSuccessListener(detected -> {
                try {
                    translateNote(note, detected, downloaded, item);
                } catch (RuntimeException error) {
                    item.send("unavailable", null);
                }
            })
            .addOnFailureListener(error -> item.send("unavailable", null));
    }

    private void translateNote(String note, String detected, Set<String> downloaded, Result item) {
        if (closed) return;
        String source = detected.split("-", 2)[0];
        if (TARGET.equals(source)) {
            item.send("original", null);
            return;
        }
        if (!SOURCES.contains(source)) {
            item.send("unsupported", null);
            return;
        }
        if (!downloaded.contains(source) || !downloaded.contains(TARGET)) {
            item.send("missing", null);
            return;
        }
        // Check the installed packs but never trigger network downloads on an order.
        Translator translator = Translation.getClient(new TranslatorOptions.Builder()
            .setSourceLanguage(source).setTargetLanguage(TARGET).build());
        active.add(translator);
        try {
            translator.translate(note).addOnCompleteListener(task -> {
                if (active.remove(translator)) translator.close();
                if (closed) return;
                if (task.isSuccessful()) item.send("translated", task.getResult());
                else item.send("unavailable", null);
            });
        } catch (RuntimeException error) {
            if (active.remove(translator)) translator.close();
            throw error;
        }
    }

    @Override public void close() {
        closed = true;
        if (identifier != null) identifier.close();
        for (Translator translator : active) translator.close();
        active.clear();
    }
}
