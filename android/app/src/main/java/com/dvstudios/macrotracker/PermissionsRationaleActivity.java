package com.dvstudios.macrotracker;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

public class PermissionsRationaleActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        
        // Open the privacy policy webpage in a browser
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://macroscan26.vercel.app/privacy-policy/"));
            startActivity(browserIntent);
        } catch (Exception e) {
            e.printStackTrace();
        }
        
        // Close the activity immediately
        finish();
    }
}
