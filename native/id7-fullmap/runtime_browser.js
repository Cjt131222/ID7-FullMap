    "use strict";
    /*
     * ID7-FullMap v0.14.1
     * Browser Runtime Integration
     * SPDX-License-Identifier: GPL-3.0-or-later
     *
     * Offline browser simulation only.
     * Reuses the existing graphics session pipeline.
     *
     * No vehicle connections.
     * No diagnostic requests.
     * No native graphics submission.
     */
    (function (root) {
        var VERSION = "0.14.1";
        var TARGET_FPS = 30;
        var FRAME_INTERVAL = 1000 / TARGET_FPS;
        var MODULE_FILES = [
            "native_themes.js",
            "native_fonts.js",
            "native_renderer.js",
            "vehicle_signals.js",
            "vehicle_profile.js",
            "media_signals.js",
            "vehicle_guard.js",
            "vehicle_adapter.js",
            "bc_adapter.js",
            "media_adapter.js",
            "renderer_adapter.js",
            "graphics_bridge.js",
            "graphics_layers.js",
            "graphics_session.js",
            "navigation_adapter.js",
            "navigation_layout.js",
            "navigation_guard.js",
            "navigation_bridge.js"
        ];
        var SHADER_FILE = "native_gauges.glsl";
        var THEME_NAMES = [
            "Luxury Hybrid",
            "Minimalist FullMap",
            "Modern BMW",
            "Classic Digital",
            "Executive FullView"
        ];
        var BC_NAMES = [
            "Standard",
            "Music",
            "G-Force",
            "Trip Data",
            "Fuel Economy",
            "Sport Displays"
        ];
        var TRACKS = [
               {
                     trackId: "simulation-track-01",
                     title: "Midnight Drive",
                     artist: "Night Avenue",
                     album: "After Dark",
                     durationMs: 200000,
                     artwork: {
                         type: "placeholder",
                         colors: ["#102338", "#3979ac"],
                         label: "MUSIC"
                     }
               },
               {
                     trackId: "simulation-track-02",
                     title: "City Lights",
                     artist: "Blue Horizon",
                     album: "Nightfall",
                     durationMs: 245000,
                     artwork: {
                         type: "placeholder",
                         colors: ["#271a42", "#8056ae"],
                         label: "MUSIC"
                     }
               },
               {
                     trackId: "simulation-track-03",
                     title: "Golden Hour",
                     artist: "Pacific Coast",
                     album: "Sunset Sessions",
                     durationMs: 218000,
                     artwork: {
                         type: "placeholder",
                         colors: ["#432519", "#b77b43"],
                         label: "MUSIC"
                     }
               }
        ];
        function clone(value) {
            return JSON.parse(JSON.stringify(value));
        }
        function isNumber(value) {
            return typeof value === "number" &&
                isFinite(value);
        }
        function clamp(value, min, max) {
            return Math.max(
                min,
                Math.min(max, value)
            );
        }
        function monotonicClock() {
            return Math.floor(
                root.performance.now()
            );
        }
        function fetchText(url) {
               return root.fetch(url, {
                   cache: "no-store",
                   credentials: "same-origin"
               }).then(function (response) {
                     if (!response.ok) {
                         throw new Error(
                             "Unable to load " +
                             url +
                             ": HTTP " +
                             response.status
                         );
                     }
                     return response.text();
               }).then(function (source) {
                     if (!source.trim()) {
                         throw new Error(
                             "Empty source: " + url
                         );
                     }
                     return source;
               });
        }
        /*
         * Restricted browser module loader.
         *
         * Only explicitly listed project files
         * may be loaded.
         *
         * No arbitrary filesystem access.
         * No network sockets.
         * No external Node.js packages.
         */
        function loadModules(baseURL) {
               var base = new URL(
                   baseURL || "./",
                   root.location.href
               );
               if (base.origin !==
                   root.location.origin) {
                     return Promise.reject(
                         new Error(
                             "Cross-origin modules are disabled"
                         )
                     );
               }
               if (base.pathname.slice(-1) !== "/") {
                     base.pathname += "/";
               }
               var sources = Object.create(null);
               var cache = Object.create(null);
               var files = MODULE_FILES.concat([
                   SHADER_FILE
               ]);
               var jobs = files.map(function (filename) {
                     var url = new URL(
                         filename,
                         base
                     ).href;
                     return fetchText(url).then(
                         function (source) {
                                   sources[filename] = source;
                            }
                     );
               });
               return Promise.all(jobs).then(
                   function () {
                            var filesystem = {
                                   readFileSync: function (
                                       filename,
                                       encoding
                                   ) {
                                          if (
                                                    filename !==
                                                        SHADER_FILE ||
                                                    encoding !== "utf8"
                                          ) {
                                                    throw new Error(
                                                        "Unsupported filesystem request"
                                                    );
                                          }
                                          return sources[SHADER_FILE];
                                   }
                            };
                            var pathModule = {
                                   join: function () {
                                          var parts =
                                              Array.prototype.slice.call(
                                                  arguments
                                              );
                                          var result = parts
                                              .filter(function (part) {
                                                       return part !== "." &&
                                                           part !== "";
                                                   })
                                                   .join("/");
                                          if (result !== SHADER_FILE) {
                                                   throw new Error(
                                                       "Unsupported path: " +
                                                       result
                                                   );
                                          }
                                          return result;
                                   }
                            };
                            function requireModule(request) {
                                   if (request === "fs") {
                                       return filesystem;
                                   }
                                   if (request === "path") {
                                       return pathModule;
                                   }
                                   if (
                                          typeof request !== "string" ||
                                          !/^\.\/[a-z_]+(?:\.js)?$/
                                              .test(request)
                                   ) {
                                          throw new Error(
                                              "Unsupported dependency: " +
                                              request
                                          );
                                   }
                                   var filename = request.slice(2);
                                   if (
                                          filename.slice(-3) !== ".js"
                                   ) {
                                          filename += ".js";
                                   }
                                   if (
                                          MODULE_FILES.indexOf(
                                              filename
                                          ) === -1
                                   ) {
                                          throw new Error(
                                              "Module not allowed: " +
                                              filename
                                          );
                                   }
                                   if (cache[filename]) {
                                          return cache[filename].exports;
                                   }
                                   var module = {
                                       exports: {}
                                   };
                                   cache[filename] = module;
                                   /*
                                    * Execute trusted project modules
                                    * using a CommonJS-style wrapper.
                                    *
                                    * Standalone Node.js tests remain
                                    * inactive because require.main
                                    * is not the loaded module.
                                    */
                                   function localRequire(name) {
                                          return requireModule(name);
                                   }
                                   localRequire.main = null;
                                   try {
                                          var execute = new Function(
                                              "require",
                                              "module",
                                              "exports",
                                              "__dirname",
                                              "__filename",
                                              sources[filename]
                                          );
                                          execute(
                                                   localRequire,
                                                   module,
                                                   module.exports,
                                                   ".",
                                                   filename
                                          );
                                   } catch (error) {
                                          delete cache[filename];
                                          throw new Error(
                                              "Module initialization failed: " +
                                              filename +
                                              ": " +
                                              error.message
                                          );
                                   }
                                   return module.exports;
                            }
                            return {
                                   session: requireModule(
                                       "./graphics_session"
                                   ),
                                   vehicle: requireModule(
                                       "./vehicle_adapter"
                                   ),
                                   media: requireModule(
                                       "./media_adapter"
                                   ),
                                   bc: requireModule(
                                       "./bc_adapter"
                                   ),
                                   fonts: requireModule(
                                       "./native_fonts"
                                   ),
                                   themes: requireModule(
                                       "./native_themes"
                                   ),
                                   navigationAdapter: requireModule("./navigation_adapter"),
                                    navigationBridge: requireModule("./navigation_bridge"),
                                    shader: sources[SHADER_FILE],
                                   moduleCount:
                                       MODULE_FILES.length
                            };
                     }
               );
        }
        /*
            * Default simulated telemetry.
            *
            * Values are fictional and do not
            * originate from a real vehicle.
            */
        function createTelemetry() {
               return {
                     speedMph: 54,
                     powerPercent: 42,
                     batteryPercent: 67,
                     fuelPercent: 72,
                     electricRangeKm: 45,
                     fuelRangeKm: 502,
                     outsideTempC: 11.1,
                     batteryTempC: 24,
                     electricPowerKw: 28,
                     regenerationPercent: 0,
                     rpm: 1650,
                     torqueNm: 180,
                     gLong: 0.12,
                     gLat: 0.08,
                     tripDistanceKm: 38.5,
                     averageSpeedKmh: 62.8,
                     consumptionL100Km: 5.52,
                     electricDrivingPercent: 64,
                     gear: "D",
                     driveMode: "HYBRID"
               };
        }
        function createPreferences() {
               return {
                     theme: 0,
                     bcMode: 0,
                     accent: "auto",
                     nightMode: true,
                     navigationEnabled: true,
                     artworkEnabled: true,
                     automaticSimulation: true
               };
        }
        function createFaults() {
               return {
                     warning: false,
                     connectionLost: false,
                     rendererLost: false,
                     telemetryPaused: false,
                     mediaPaused: false,
                     ignitionOff: false,
                     vehicleNotReady: false,
                      navigationPaused: false,
                      navigationFrozen: false
               };
        }
        function createPlayback() {
               return {
                     trackIndex: 0,
                     positionMs: 86000,
                     playing: true
               };
        }
        function createPerformance() {
               return {
                     fps: 0,
                     averageFrameMs: 0,
                     lastFrameMs: 0,
                     totalFrames: 0,
                     activeFrames: 0,
                     fallbackFrames: 0,
                     renderErrors: 0
               };
        }
        function createRuntime(modules, options) {
               options = options || {};
               var clock = monotonicClock;
               var session =
                   modules.session.createSession({
                       clock: clock
                   });
               var navigation = modules.navigationBridge.createBridge({clock: clock});
                var provider = "apple-maps";
                var layout = "full-width";
                var guidanceEnabled = true;
                var navConnected = true;
                var navSequence = 0;
                var contentId = null;
                function configureNavigation() {
                    navigation = modules.navigationBridge.createBridge({clock: clock});
                    navSequence = 0;
                    contentId = null;
                    navigation.setLayout(layout);
                    navigation.setGuidanceEnabled(guidanceEnabled);
                    navigation.setNavigationEnabled(preferences.navigationEnabled);
                    navigation.setNightMode(preferences.nightMode);
                    if (navConnected) navigation.connect(provider);
                }
                function setNavigationProvider(value) {
                    if (["apple-maps", "waze", "google-maps"].indexOf(value) < 0) return false;
                    provider = value;
                    configureNavigation();
                    return true;
                }
                function setNavigationLayout(value) {
                    if (["full-width", "native-map", "hidden"].indexOf(value) < 0) return false;
                    layout = value;
                    navigation.setLayout(value);
                    return true;
                }
                function setGuidanceEnabled(value) {
                    guidanceEnabled = value === true;
                    navigation.setGuidanceEnabled(guidanceEnabled);
                    return guidanceEnabled;
                }
                function setNavigationConnected(value) {
                    navConnected = value === true;
                    configureNavigation();
                    return navConnected;
                }
                function advanceNavigation(now) {
                    navigation.setNavigationEnabled(preferences.navigationEnabled);
                    navigation.setNightMode(preferences.nightMode);
                    if (!navConnected || faults.navigationPaused) return;
                    navSequence++;
                    if (!faults.navigationFrozen || contentId === null) contentId = "simulation-map-" + navSequence;
                    navigation.ingest(modules.navigationAdapter.createTestFrame(provider, navSequence, now, {
                        contentId: contentId, routeActive: true, nightMode: preferences.nightMode
                    }));
                }
                var telemetry = createTelemetry();
               var preferences = createPreferences();
               var faults = createFaults();
               var playback = createPlayback();
               var performanceData =
                   createPerformance();
               var listeners = [];
               var running = false;
               var animationId = null;
               var lastTick = null;
               var startTime = null;
               var fpsStart = null;
               var fpsFrames = 0;
               var frameTimes = [];
               var latestFrame = null;
               var lastError = null;
               var bcCounter = 0;
               var bcInitialized = false;
               var lastBCPress = null;
               function applyPreferences() {
                     session.setTheme(
                         preferences.theme
                     );
                     session.setBCMode(
                         preferences.bcMode
                     );
                     session.setAccent(
                         preferences.accent
                     );
                     session.setNightMode(
                         preferences.nightMode
                     );
                     session.setNavigationEnabled(
                         preferences.navigationEnabled
                     );
                     session.setArtworkEnabled(
                         preferences.artworkEnabled
                     );
               }
               function getStatus() {
                     return {
                            version: VERSION,
                            running: running,
                            targetFPS: TARGET_FPS,
                            loadedModules:
                                modules.moduleCount,
                            preferences: clone(
                                preferences
                            ),
                            telemetry: clone(
                                telemetry
                            ),
                            faults: clone(faults),
                            playback: clone(playback),
                            performance: clone(
                                performanceData
                            ),
                            session: session.getStatus(),
                             navigation: navigation.getStatus(),
                             navigationProvider: provider,
                             navigationLayout: layout,
                             navigationConnected: navConnected,
                             guidanceEnabled: guidanceEnabled,
                            lastError: lastError,
                            simulationOnly: true,
                            liveTelemetryVerified: false,
                            nativeOutputEnabled: false,
                            vehicleOutputAllowed: false,
                            factoryFallbackVerified: false
                     };
               }
               function notify(frame) {
                     var status = getStatus();
                     listeners.slice().forEach(
                         function (listener) {
                                   try {
                                          listener(
                                              clone(frame),
                                              clone(status)
                                          );
                                   } catch (error) {
                                          console.error(
                                              "Preview listener error:",
                                              error
                                          );
                                   }
                            }
                     );
               }
               /*
                * Simulated telemetry movement.
                *
                * Automatic simulation can be
                * disabled for manual adjustments.
                */
               function advanceTelemetry(now, delta) {
                     if (!preferences.automaticSimulation) {
                            return;
                     }
                     var elapsed =
                         (now - startTime) / 1000;
                     telemetry.speedMph = clamp(
                            54 +
                            Math.sin(elapsed * 0.32) * 22,
                            0,
                            160
                     );
                     telemetry.powerPercent = clamp(
                            42 +
                            Math.sin(elapsed * 0.48) * 28,
                            0,
                            100
                     );
                     telemetry.gLong =
                         Math.sin(elapsed * 0.65) * 0.28;
                     telemetry.gLat =
                         Math.sin(elapsed * 0.38) * 0.22;
                     telemetry.electricPowerKw =
                         telemetry.powerPercent * 0.67;
                     telemetry.torqueNm =
                         telemetry.powerPercent * 4.3;
                     telemetry.rpm =
                         Math.round(
                             800 +
                             telemetry.powerPercent * 20
                         );
                     telemetry.tripDistanceKm +=
                            telemetry.speedMph *
                            1.609344 *
                            delta /
                            3600000;
               }
               function advancePlayback(delta) {
                     if (!playback.playing) {
                            return;
                     }
                     playback.positionMs += delta;
                     var track =
                         TRACKS[playback.trackIndex];
                     if (
                            playback.positionMs >=
                            track.durationMs
                     ) {
                            playback.trackIndex =
                                   (playback.trackIndex + 1) %
                                   TRACKS.length;
                            playback.positionMs = 0;
                     }
               }
               function createVehicleFrame(now) {
                     var frame =
                         modules.vehicle.createTestFrame(
                             now
                         );
                     var values = frame.values;
                     values.speedKmh =
                         telemetry.speedMph * 1.609344;
                     values.powerPercent =
                         telemetry.powerPercent;
                     values.soc =
                         telemetry.batteryPercent;
                     values.fuelPercent =
                         telemetry.fuelPercent;
                     values.erangeKm =
                         telemetry.electricRangeKm;
                     values.frangeKm =
                         telemetry.fuelRangeKm;
                     values.outsideTempC =
                         telemetry.outsideTempC;
                     values.battTempC =
                         telemetry.batteryTempC;
                     values.hvKw =
                         telemetry.electricPowerKw;
                     values.regenerationPercent =
                         telemetry.regenerationPercent;
                     values.rpm =
                         telemetry.rpm;
                     values.torqueNm =
                         telemetry.torqueNm;
                     values.gLong =
                         telemetry.gLong;
                     values.gLat =
                            telemetry.gLat;
                     values.tripDistanceKm =
                         telemetry.tripDistanceKm;
                     values.averageSpeedKmh =
                         telemetry.averageSpeedKmh;
                     values.consumptionL100Km =
                         telemetry.consumptionL100Km;
                     values.electricDrivingPercent =
                         telemetry.electricDrivingPercent;
                     values.stage =
                         telemetry.gear;
                     values.driveMode =
                         telemetry.driveMode;
                     values.warningActive =
                         faults.warning;
                     values.ignitionOn =
                         !faults.ignitionOff;
                     values.vehicleReady =
                         !faults.vehicleNotReady;
                     values.bcCounter =
                         bcCounter;
                     return frame;
               }
               function createMediaFrame(now) {
                     var frame =
                         modules.media.createTestFrame(
                             now
                         );
                     var track =
                         TRACKS[playback.trackIndex];
                     frame.values.trackId =
                         track.trackId;
                     frame.values.title =
                         track.title;
                     frame.values.artist =
                         track.artist;
                     frame.values.album =
                         track.album;
                     frame.values.durationMs =
                            track.durationMs;
                     frame.values.positionMs =
                         Math.floor(
                             playback.positionMs
                         );
                     frame.values.playing =
                         playback.playing;
                     /*
                      * Preserve the adapter's existing
                      * validated placeholder artwork.
                      *
                      * Track-specific visual colors
                      * are available separately.
                      */
                     return frame;
               }
               function updatePerformance(
                   now,
                   duration,
                   frame
               ) {
                     performanceData.totalFrames++;
                     performanceData.lastFrameMs =
                         duration;
                     if (frame.customDisplayVisible) {
                            performanceData.activeFrames++;
                     } else {
                            performanceData.fallbackFrames++;
                     }
                     frameTimes.push(duration);
                     if (frameTimes.length > 60) {
                            frameTimes.shift();
                     }
                     var sum = 0;
                     for (
                         var i = 0;
                         i < frameTimes.length;
                         i++
                     ) {
                            sum += frameTimes[i];
                     }
                     performanceData.averageFrameMs =
                         sum / frameTimes.length;
                     if (fpsStart === null) {
                            fpsStart = now;
                     }
                     fpsFrames++;
                     if (now - fpsStart >= 1000) {
                            performanceData.fps =
                                   fpsFrames * 1000 /
                                   (now - fpsStart);
                            fpsFrames = 0;
                            fpsStart = now;
                     }
               }
               function validateFrame(frame) {
                     return frame &&
                            frame.simulationOnly === true &&
                            frame.nativeOutputEnabled === false &&
                            frame.vehicleOutputAllowed === false &&
                            frame.factoryFallbackRequired === true &&
                            frame.factoryFallbackVerified === false &&
                            frame.factoryFallbackExecuted === false;
               }
               function tick() {
                     if (!running) {
                            return null;
                     }
                     var started =
                         root.performance.now();
                     var now = clock();
                     var delta = lastTick === null
                            ? 0
                            : clamp(
                                now - lastTick,
                                0,
                                250
                            );
                     lastTick = now;
                     advanceTelemetry(now, delta);
                     advancePlayback(delta);
                     try {
                            if (!faults.telemetryPaused) {
                                   var vehicleResult =
                                       session.ingestVehicle(
                                                   createVehicleFrame(now)
                                          );
                                   if (
                                          vehicleResult.accepted !== true
                                   ) {
                                          throw new Error(
                                              "Simulated vehicle input rejected"
                                          );
                                   }
                            }
                            if (!faults.mediaPaused) {
                                   var mediaResult =
                                       session.ingestMedia(
                                                   createMediaFrame(now)
                                          );
                                   if (
                                          mediaResult.accepted !== true
                                   ) {
                                          throw new Error(
                                              "Simulated media input rejected"
                                          );
                                   }
                            }
                            session.reportRenderer(
                                !faults.rendererLost
                            );
                            session.reportConnection(
                                !faults.connectionLost
                            );
                            var frame = session.tick();
                            if (!validateFrame(frame)) {
                                   throw new Error(
                                       "Unprotected session output rejected"
                                   );
                            }
                            advanceNavigation(now);
                             frame = navigation.renderFrame(frame);
                             if (!validateFrame(frame)) throw new Error("Unprotected navigation output rejected");
                             latestFrame = clone(frame);
                            var duration =
                                root.performance.now() -
                                started;
                            updatePerformance(
                                now,
                                duration,
                                frame
                            );
                            lastError = null;
                            notify(frame);
                            return clone(frame);
                     } catch (error) {
                            performanceData.renderErrors++;
                            lastError = error.message;
                            stop();
                            return null;
                     }
               }
               function animationLoop() {
                     if (!running) {
                            return;
                     }
                     var now = clock();
                     if (
                            lastTick === null ||
                            now - lastTick >=
                                FRAME_INTERVAL - 1
                     ) {
                            tick();
                     }
                     if (running) {
                            animationId =
                                root.requestAnimationFrame(
                                    animationLoop
                                );
                     }
               }
               function start() {
                     if (running) {
                            return true;
                     }
                     if (
                            session.start() !== true
                     ) {
                            return false;
                     }
                     applyPreferences();
                      configureNavigation();
                     running = true;
                     lastTick = null;
                     startTime = clock();
                     fpsStart = null;
                     fpsFrames = 0;
                     bcInitialized = false;
                     lastBCPress = null;
                     animationId =
                         root.requestAnimationFrame(
                             animationLoop
                         );
                     return true;
               }
               function stop() {
                     running = false;
                     if (animationId !== null) {
                            root.cancelAnimationFrame(
                                animationId
                            );
                            animationId = null;
                     }
                     lastTick = null;
                     performanceData.fps = 0;
                     navigation.disconnect("runtime-stopped");
                      var frame = session.stop();
                     latestFrame = validateFrame(frame)
                            ? clone(frame)
                            : null;
                     notify(latestFrame);
                     return clone(latestFrame);
               }
               function setTheme(index) {
                     if (
                            !isNumber(index) ||
                            Math.floor(index) !== index ||
                            index < 0 ||
                            index >= THEME_NAMES.length
                     ) {
                            return false;
                     }
                     if (
                            session.setTheme(index) !== true
                     ) {
                            return false;
                     }
                     preferences.theme = index;
                     return true;
               }
               function setBCMode(index) {
                     if (
                            !isNumber(index) ||
                            Math.floor(index) !== index ||
                            index < 0 ||
                            index >= BC_NAMES.length
                     ) {
                            return false;
                     }
                     if (
                            session.setBCMode(index) !== true
                     ) {
                            return false;
                     }
                     preferences.bcMode = index;
                     return true;
               }
               /*
                * Simulated BC button events.
                *
                * Uses the existing offline BC
                * adapter rather than intercepting
                * any physical vehicle controls.
                */
               function pressBC() {
                     if (!running) {
                            return false;
                     }
                     var now = clock();
                     if (
                            lastBCPress !== null &&
                            now - lastBCPress < 300
                     ) {
                            return false;
                     }
                     if (!bcInitialized) {
                            var baseline =
                                session.ingestBC(
                                          modules.bc.createTestEvent(
                                              bcCounter,
                                              now
                                          )
                                   );
                            if (baseline.accepted !== true) {
                                   return false;
                            }
                            bcInitialized = true;
                     }
                     bcCounter =
                         (bcCounter + 1) % 65536;
                     var result =
                         session.ingestBC(
                                   modules.bc.createTestEvent(
                                       bcCounter,
                                       now
                                   )
                            );
                     lastBCPress = now;
                     if (result.changed === true) {
                            preferences.bcMode =
                                   (preferences.bcMode + 1) %
                                   BC_NAMES.length;
                            return true;
                     }
                     return false;
               }
               function setAccent(accent) {
                     if (
                            session.setAccent(accent) !== true
                     ) {
                            return false;
                     }
                     preferences.accent = accent;
                     return true;
               }
               function setNightMode(enabled) {
                     preferences.nightMode =
                         enabled === true;
                     session.setNightMode(
                         preferences.nightMode
                     );
                     return preferences.nightMode;
               }
               function setNavigationEnabled(enabled) {
                     preferences.navigationEnabled =
                         enabled === true;
                     session.setNavigationEnabled(
                         preferences.navigationEnabled
                     );
                     return preferences.navigationEnabled;
               }
               function setArtworkEnabled(enabled) {
                     preferences.artworkEnabled =
                         enabled === true;
                     session.setArtworkEnabled(
                         preferences.artworkEnabled
                     );
                     return preferences.artworkEnabled;
               }
               function setAutomaticSimulation(enabled) {
                     preferences.automaticSimulation =
                         enabled === true;
                     return preferences.automaticSimulation;
               }
               function setTelemetry(name, value) {
                     var ranges = {
                            speedMph: [0, 160],
                            powerPercent: [0, 100],
                            batteryPercent: [0, 100],
                            fuelPercent: [0, 100],
                            electricRangeKm: [0, 1000],
                            fuelRangeKm: [0, 2500],
                            outsideTempC: [-60, 80],
                            batteryTempC: [-60, 100],
                            electricPowerKw: [-300, 300],
                            regenerationPercent: [0, 100],
                            rpm: [0, 10000],
                            torqueNm: [-2000, 2000],
                            gLong: [-3, 3],
                            gLat: [-3, 3],
                            tripDistanceKm: [0, 100000],
                            averageSpeedKmh: [0, 350],
                            consumptionL100Km: [0, 100],
                            electricDrivingPercent: [0, 100]
                     };
                     if (name === "gear") {
                            if (
                                   ["P", "R", "N", "D", "S", "M"]
                                       .indexOf(value) === -1
                            ) {
                                   return false;
                            }
                            telemetry.gear = value;
                            return true;
                     }
                     if (name === "driveMode") {
                            if (
                                   [
                                       "HYBRID",
                                       "ELECTRIC",
                                       "SPORT",
                                       "ADAPTIVE",
                                       "BATTERY CONTROL"
                                   ].indexOf(value) === -1
                            ) {
                                   return false;
                            }
                            telemetry.driveMode = value;
                            return true;
                     }
                     if (
                            !Object.prototype.hasOwnProperty.call(
                                 ranges,
                                 name
                            ) ||
                            !isNumber(value)
                     ) {
                            return false;
                     }
                     var range = ranges[name];
                     if (
                            value < range[0] ||
                            value > range[1]
                     ) {
                            return false;
                     }
                     telemetry[name] = value;
                     return true;
               }
               function setFault(name, enabled) {
                     if (
                            !Object.prototype.hasOwnProperty.call(
                                faults,
                                name
                            )
                     ) {
                            return false;
                     }
                     faults[name] =
                         enabled === true;
                     if (
                            name === "connectionLost" &&
                            running
                     ) {
                            session.reportConnection(
                                !faults[name]
                            );
                     }
                     if (
                            name === "rendererLost" &&
                            running
                     ) {
                            session.reportRenderer(
                                !faults[name]
                            );
                     }
                     return true;
               }
               function clearFaults() {
                     faults = createFaults();
                     return clone(faults);
               }
               function nextTrack() {
                     playback.trackIndex =
                            (playback.trackIndex + 1) %
                            TRACKS.length;
                     playback.positionMs = 0;
                     return getTrack();
               }
               function previousTrack() {
                     playback.trackIndex =
                            (
                                   playback.trackIndex -
                                   1 +
                                   TRACKS.length
                            ) %
                            TRACKS.length;
                     playback.positionMs = 0;
                     return getTrack();
               }
               function togglePlayback() {
                     playback.playing =
                         !playback.playing;
                     return playback.playing;
               }
               function seek(seconds) {
                     if (!isNumber(seconds)) {
                            return false;
                     }
                     var duration =
                         TRACKS[
                             playback.trackIndex
                         ].durationMs;
                     playback.positionMs = clamp(
                            seconds * 1000,
                            0,
                            duration
                     );
                     return true;
               }
               function getTrack() {
                     return clone(
                         TRACKS[playback.trackIndex]
                     );
               }
               function subscribe(listener) {
                     if (
                            typeof listener !== "function"
                     ) {
                            throw new Error(
                                "Invalid runtime listener"
                            );
                     }
                     listeners.push(listener);
                     return function unsubscribe() {
                            var index =
                                listeners.indexOf(listener);
                            if (index !== -1) {
                                   listeners.splice(index, 1);
                            }
                     };
               }
               function reset() {
                     var wasRunning = running;
                     stop();
                     session.reset();
                      provider = "apple-maps";
                      layout = "full-width";
                      guidanceEnabled = true;
                      navConnected = true;
                     telemetry = createTelemetry();
                     preferences = createPreferences();
                     faults = createFaults();
                     playback = createPlayback();
                     performanceData =
                         createPerformance();
                     frameTimes = [];
                     latestFrame = null;
                     lastError = null;
                     bcCounter = 0;
                     bcInitialized = false;
                     lastBCPress = null;
                     fpsStart = null;
                     fpsFrames = 0;
                     configureNavigation();
                      if (wasRunning) {
                            start();
                     }
                     return getStatus();
               }
               return {
                     version: VERSION,
                     start: start,
                     stop: stop,
                     tick: tick,
                     reset: reset,
                     subscribe: subscribe,
                     getStatus: getStatus,
                     getLatestFrame: function () {
                            return clone(latestFrame);
                     },
                     getShaderSource: function () {
                            return modules.shader;
                     },
                     getTrack: getTrack,
                     getThemeNames: function () {
                            return THEME_NAMES.slice();
                     },
                     getBCNames: function () {
                            return BC_NAMES.slice();
                     },
                     setNavigationProvider: setNavigationProvider,
                      setNavigationLayout: setNavigationLayout,
                      setGuidanceEnabled: setGuidanceEnabled,
                      setNavigationConnected: setNavigationConnected,
                      setTheme: setTheme,
                     setBCMode: setBCMode,
                     pressBC: pressBC,
                     setAccent: setAccent,
                     setNightMode: setNightMode,
                     setNavigationEnabled:
                         setNavigationEnabled,
                     setArtworkEnabled:
                         setArtworkEnabled,
                     setAutomaticSimulation:
                         setAutomaticSimulation,
                     setTelemetry: setTelemetry,
                     setFault: setFault,
                     clearFaults: clearFaults,
                     nextTrack: nextTrack,
                     previousTrack: previousTrack,
                     togglePlayback: togglePlayback,
                     seek: seek,
                     canConnectToVehicle: function () {
                            return false;
                     },
                     canRenderOnVehicle: function () {
                            return false;
                     }
               };
        }
        root.ID7FullMapRuntime = {
            version: VERSION,
            create: function (options) {
                options = options || {};
                return loadModules(options.baseURL).then(function (modules) {
                    return createRuntime(modules, options);
                });
            },
            getConfiguration: function () {
                return {version: VERSION, targetFPS: TARGET_FPS, moduleCount: MODULE_FILES.length, simulationOnly: true, nativeOutputEnabled: false, vehicleOutputAllowed: false};
            },
            canConnectToVehicle: function () { return false; },
            canRenderOnVehicle: function () { return false; }
        };
    }(window));
