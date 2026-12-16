package io.github.matfaye.penlab;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PICK=1, SAVE=2;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private byte[] pending;
    private static boolean local(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getAuthority());
    }
    private void message(String en, String zh) {
        String msg="zh".equals(Locale.getDefault().getLanguage()) ? zh : en;
        runOnUiThread(()-> Toast.makeText(getApplicationContext(),msg,Toast.LENGTH_LONG).show());
    }
    private static String mime(String file) {
        if(file.endsWith(".html"))return "text/html";
        if(file.endsWith(".css"))return "text/css";
        if(file.endsWith(".js"))return "application/javascript";
        if(file.endsWith(".svg"))return "image/svg+xml";
        if(file.endsWith(".json"))return "application/json";
        if(file.endsWith(".mp4"))return "video/mp4";
        if(file.endsWith(".txt"))return "text/plain";
        return "application/octet-stream";
    }
    private WebResourceResponse content(Uri url) {
        String path=url.getPath();
        if(local(url) && path!=null && path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..")) {
            try {
                String name=path.substring(1);
                String type=mime(name);
                String charset=type.startsWith("text/")||type.contains("javascript")||type.contains("json") ? "UTF-8":null;
                return new WebResourceResponse(type,charset,getAssets().open(name));
            } catch(IOException missing) { /* Return a local 404. */ }
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Not found",null,new ByteArrayInputStream(new byte[0]));
    }
    @Override @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v,i)->{
            if(Build.VERSION.SDK_INT>=30){
                android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            }else v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return WindowInsets.CONSUMED;
        });
        if(Build.VERSION.SDK_INT<30)root.setOnApplyWindowInsetsListener(null);
        web=new WebView(this);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest r){
                Uri u=r.getUrl();
                if("blob".equals(u.getScheme())||"data".equals(u.getScheme()))return null;
                return content(u);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl();
                if(local(u)&&"/index.html".equals(u.getPath()))return false;
                if("https".equals(u.getScheme()) && request.isForMainFrame() &&
                  Arrays.asList("github.com","raw.githubusercontent.com","doi.org","creativecommons.org","norvig.com","riri-y.github.io").contains(u.getHost())) {
                    try{startActivity(new Intent(Intent.ACTION_VIEW,u));}
                    catch(ActivityNotFoundException e){message("No browser available.","找不到浏览器。");}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> out, FileChooserParams args) {
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=out;
                boolean video=String.join(",",args.getAcceptTypes()).contains("video");
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(video?"video/*":"*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(pick,PICK);}
                catch(ActivityNotFoundException e){chooser=null;out.onReceiveValue(null);message("No file picker found.","找不到系统文件选择器。");}
                return true;
            }
        });
        web.addJavascriptInterface(new Export(),"PenLabFiles");
        web.loadUrl(HOME);
    }
    // The app has no internet permission. This single exposed method can only open
    // a system Save dialog for a bounded text export. The user chooses the destination.
    public final class Export {
        @JavascriptInterface public void save(String name,String data) {
            if(name==null||data==null||data.length()>2097152||!name.matches("penlab-[a-z0-9-]{1,40}[.](json|csv|svg)"))return;
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed()||pending!=null)return;
                String current=web.getUrl();
                if(!HOME.equals(current)&&(current==null||!current.startsWith(HOME+"#")))return;
                String kind=name.endsWith(".csv")?"text/csv":mime(name);
                pending=data.getBytes(StandardCharsets.UTF_8);
                try{
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(kind).putExtra(Intent.EXTRA_TITLE,name),SAVE);
                }catch(ActivityNotFoundException e){pending=null;message("Save dialog unavailable.","找不到保存窗口。");}
            });
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        Uri uri=result==RESULT_OK && data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(request==PICK && chooser!=null){
            ValueCallback<Uri[]> cb=chooser;chooser=null;
            cb.onReceiveValue(uri==null?null:new Uri[]{uri});
        }
        if(request==SAVE){
            byte[] bytes=pending;pending=null;
            final Uri destination=uri;
            if(destination!=null && bytes!=null)new Thread(()->{
                try(OutputStream os=getContentResolver().openOutputStream(destination,"wt")){
                    if(os==null) throw new IOException();
                    os.write(bytes);
                }catch(IOException|SecurityException ex){message("Unable to save the file.","保存失败。");return;}
                message("File saved.","文件已保存。");
            }).start();
        }
    }
    @Override protected void onDestroy(){
        if(chooser!=null)chooser.onReceiveValue(null);
        web.removeJavascriptInterface("PenLabFiles");web.destroy();
        super.onDestroy();
    }
}
