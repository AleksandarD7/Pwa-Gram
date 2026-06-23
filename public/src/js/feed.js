var shareImageButton = document.querySelector('#share-image-button');
var createPostArea = document.querySelector('#create-post');
var closeCreatePostModalButton = document.querySelector('#close-create-post-modal-btn');
var sharedMomentsArea = document.querySelector('#shared-moments');
var form = document.querySelector('form');
var titleInput = document.querySelector('#title');
var locationInput = document.querySelector('#location');
var videoPlayer = document.querySelector('#player');
var canvasElement = document.querySelector('#canvas');
var captureButton = document.querySelector('#capture-btn');
var imagePicker = document.querySelector('#image-picker');
var imagePickerArea = document.querySelector('#pick-image');
var picture;

var locationButton = document.querySelector('#location-btn');
var locationLoader = document.querySelector('#location-loader');

locationLoader.style.display = 'none';

function initializeMedia() {
  if (!('mediaDevices' in navigator)) {
    navigator.mediaDevices = {};
  }

  if (!('getUserMedia' in navigator.mediaDevices)) {
    navigator.mediaDevices.getUserMedia = function(constraints) {
      var getUserMedia = navigator.webkitGetUserMedia || navigator.mozGetUserMedia;

      if (!getUserMedia) {
        return Promise.reject(new Error('getUserMedia is not implemented!'));
      }

      return new Promise(function(resolve, reject) {
        getUserMedia.call(navigator, constraints, resolve, reject);
      });
    };
  }

  navigator.mediaDevices.getUserMedia({video: true})
    .then(function(stream) {
      videoPlayer.srcObject = stream;
      videoPlayer.style.display = 'block';
    })
    .catch(function(err) {
      imagePickerArea.style.display = 'block';
    });
}

captureButton.addEventListener('click', function(event) {
  canvasElement.style.display = 'block';
  videoPlayer.style.display = 'none';
  captureButton.style.display = 'none';
  var context = canvasElement.getContext('2d');
  context.drawImage(videoPlayer, 0, 0, canvasElement.width, videoPlayer.videoHeight / (videoPlayer.videoWidth / canvasElement.width));
  videoPlayer.srcObject.getVideoTracks().forEach(function(track) {
    track.stop();
  });
  picture = dataURItoBlob(canvasElement.toDataURL());
});

imagePicker.addEventListener('change', function(event) {
  picture = event.target.files[0];
});

function openCreatePostModal() {
  createPostArea.style.transform = 'translateY(0)';
  initializeMedia();

  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function(choiceResult) {
      console.log(choiceResult.outcome);
      if (choiceResult.outcome === 'dismissed') {
        console.log('User cancelled installation');
      } else {
        console.log('User added to home screen');
      }
    });
    deferredPrompt = null;
  }
}

function closeCreatePostModal() {
  createPostArea.style.transform = 'translateY(100vh)';
  imagePickerArea.style.display = 'none';
  videoPlayer.style.display = 'none';
  canvasElement.style.display = 'none';
}

shareImageButton.addEventListener('click', openCreatePostModal);
closeCreatePostModalButton.addEventListener('click', closeCreatePostModal);

function onSaveButtonClicked(event) {
  debugger
  console.log('clicked');
  if ('caches' in window) {
    caches.open('user-requested')
      .then(function(cache) {
        cache.add('https://httpbin.org/get');
        cache.add('/src/images/sf-boat.jpg');
      });
  }
}

function clearCards() {
  while (sharedMomentsArea.hasChildNodes()) {
    sharedMomentsArea.removeChild(sharedMomentsArea.lastChild);
  }
}

function createCard(data) {
  var cardWrapper = document.createElement('div');
  cardWrapper.className = 'shared-moment-card mdl-card mdl-shadow--2dp';
  var cardTitle = document.createElement('div');
  cardTitle.className = 'mdl-card__title';
  cardTitle.style.backgroundImage = 'url(' + data.image + ')';
  cardTitle.style.backgroundSize = 'cover';
  cardWrapper.appendChild(cardTitle);
  var cardTitleTextElement = document.createElement('h2');
  cardTitleTextElement.style.color = 'white';
  cardTitleTextElement.className = 'mdl-card__title-text';
  cardTitleTextElement.textContent = data.title;
  cardTitle.appendChild(cardTitleTextElement);
  var cardSupportingText = document.createElement('div');
  cardSupportingText.className = 'mdl-card__supporting-text';
  cardSupportingText.textContent = data.location;
  cardSupportingText.style.textAlign = 'center';
  cardWrapper.appendChild(cardSupportingText);
  componentHandler.upgradeElement(cardWrapper);
  sharedMomentsArea.appendChild(cardWrapper);
}

function updateUI(data) {
  clearCards();
  for (var i = 0; i < data.length; i++) {
    createCard(data[i]);
  }
}

// READ posts from database
var url = 'https://course-pwa-app-default-rtdb.firebaseio.com/posts.json';
var networkDataReceived = false;

fetch(url)
  .then(function(res) {
    return res.json();
  })
  .then(function(data) {
    networkDataReceived = true;
    console.log('From web', data);
    var dataArray = [];
    for (var key in data) {
      dataArray.push(data[key]);
    }
    updateUI(dataArray);
  })
  .catch(function(err) {
    console.log('Fetch failed, likely offline or wrong URL:', err);
  });

if ('indexedDB' in window) {
  readAllData('posts')
    .then(function(data) {
      if (!networkDataReceived) {
        console.log('From cache', data);
        updateUI(data);
      }
    });
}

// WRITE posts via Cloud Function (online fallback)
function sendData() {
  var id = new Date().toISOString();
  var postData = new FormData();
  postData.append('id', id);
  postData.append('title', titleInput.value);
  postData.append('location', locationInput.value);
  postData.append('file', picture, id + '.png');

  fetch('https://storepostdata-24oz3ndbmq-uc.a.run.app', {
    method: 'POST',
    body: postData
  })
    .then(function(res) {
      console.log('Sent data', res);
      updateUI();
    });
}

locationButton.addEventListener('click', function() {

  if (!('geolocation' in navigator)) {
    return;
  }

  locationLoader.style.display = 'block';

  navigator.geolocation.getCurrentPosition(
    function(position) {

      var lat = position.coords.latitude;
      var lng = position.coords.longitude;

      fetch(
        'https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' +
        lat +
        '&lon=' +
        lng
      )
        .then(function(response) {
          return response.json();
        })
        .then(function(data) {

          locationLoader.style.display = 'none';

          var city =
            data.address.city ||
            data.address.town ||
            data.address.village ||
            '';

          var country = data.address.country || '';

          locationInput.value = city + ', ' + country;

          locationInput.parentElement.classList.add('is-dirty');
        })
        .catch(function(err) {

          locationLoader.style.display = 'none';

          locationInput.value =
            lat.toFixed(4) + ', ' +
            lng.toFixed(4);

          locationInput.parentElement.classList.add('is-dirty');

          console.log(err);
        });
    },
    function(err) {
      locationLoader.style.display = 'none';
      alert('Could not fetch location, please enter manually!');
      console.log(err);
    }
  );
});

form.addEventListener('submit', function(event) {
  event.preventDefault();

  if (titleInput.value.trim() === '' || locationInput.value.trim() === '') {
    alert('Please enter valid data!');
    return;
  }

  closeCreatePostModal();

  if ('serviceWorker' in navigator && 'SyncManager' in window) {
    navigator.serviceWorker.ready
      .then(function(sw) {

        // ✅ FIX: Convert Blob/File to Base64 string before saving to IndexedDB
        // Blobs/Files don't survive IDB storage reliably in service workers
        var reader = new FileReader();
        reader.readAsDataURL(picture);
        reader.onloadend = function() {
          var base64Image = reader.result; // safe Base64 string

          var post = {
            id: new Date().toISOString(),
            title: titleInput.value,
            location: locationInput.value,
            picture: base64Image  // ✅ Base64 string instead of raw Blob
          };

          writeData('sync-posts', post)
            .then(function() {
              return sw.sync.register('sync-new-posts');
            })
            .then(function() {
              var snackbarContainer = document.querySelector('#confirmation-toast');
              var data = {message: 'Your Post was saved for syncing!'};
              snackbarContainer.MaterialSnackbar.showSnackbar(data);
            })
            .catch(function(err) {
              console.log(err);
            });
        };

        reader.onerror = function(err) {
          console.log('Error reading image file:', err);
        };
      });
  } else {
    sendData();
  }
});