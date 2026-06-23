var functions = require("firebase-functions");
var admin = require("firebase-admin");
var cors = require("cors")({ origin: true });
var webpush = require("web-push");
var fs = require("fs");
var UUID = require("uuid-v4");
var os = require("os");
var Busboy = require("busboy");
var path = require('path');

const { Storage } = require("@google-cloud/storage");

// Use default credentials - no service account key file needed
admin.initializeApp({
  databaseURL: "https://course-pwa-app-default-rtdb.firebaseio.com"
});

// Use default credentials for storage too
var gcs = new Storage({ projectId: "course-pwa-app" });

exports.storePostData = functions.https.onRequest(function(request, response) {
  cors(request, response, function() {
    var uuid = UUID();

    const busboy = Busboy({ headers: request.headers });
    let upload;
    const fields = {};

    busboy.on("file", (fieldname, file, info) => {
      const { filename, encoding, mimeType } = info;
      console.log(`File [${fieldname}] filename: ${filename}, encoding: ${encoding}, mimetype: ${mimeType}`);
      const filepath = path.join(os.tmpdir(), filename);
      upload = { file: filepath, type: mimeType };
      file.pipe(fs.createWriteStream(filepath));
    });

    busboy.on('field', function(fieldname, val) {
      fields[fieldname] = val;
    });

    busboy.on("finish", () => {
      var bucket = gcs.bucket("course-pwa-app.firebasestorage.app");
      bucket.upload(
        upload.file,
        {
          uploadType: "media",
          metadata: {
            metadata: {
              contentType: upload.type,
              firebaseStorageDownloadTokens: uuid
            }
          }
        },
        function(err, uploadedFile) {
          if (!err) {
            admin
              .database()
              .ref("posts")
              .push({
                id: fields.id,
                title: fields.title,
                location: fields.location,
                image:
                  "https://firebasestorage.googleapis.com/v0/b/" +
                  bucket.name +
                  "/o/" +
                  encodeURIComponent(uploadedFile.name) +
                  "?alt=media&token=" +
                  uuid
              })
              .then(function() {
                webpush.setVapidDetails(
                  "aleksandar.dimovski09@gmail.com",
                  "BPxFvD00XKeVBYOT-3OwAbR8oxQdUHxU6xDVjU2cyrw1w8hhi-oLE57zQLD4wyj-LJJSEao-2wD9Xj6eoePCSYc",
                  "2u_VJ76trjCHP2LOa3ehUnpt_LCGHon78m-VAHwgGK8"
                );
                return admin
                  .database()
                  .ref("subscriptions")
                  .once("value");
              })
              .then(function(subscriptions) {
                subscriptions.forEach(function(sub) {
                  var pushConfig = {
                    endpoint: sub.val().endpoint,
                    keys: {
                      auth: sub.val().keys.auth,
                      p256dh: sub.val().keys.p256dh
                    }
                  };
                  webpush
                    .sendNotification(
                      pushConfig,
                      JSON.stringify({
                        title: "New Post",
                        content: "New Post added!",
                        openUrl: "/help"
                      })
                    )
                    .catch(function(err) {
                      console.log(err);
                    });
                });
                response.status(201).json({ message: "Data stored", id: fields.id });
              })
              .catch(function(err) {
                response.status(500).json({ error: err });
              });
          } else {
            console.log(err);
            response.status(500).json({ error: err });
          }
        }
      );
    });

    busboy.end(request.rawBody);
  });
});