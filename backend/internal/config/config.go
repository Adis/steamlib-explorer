// Package config reads the service settings from environment variables.
package config

import (
	"fmt"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/Adis/steamlib-explorer/backend/internal/paths"
)

type Config struct {
	// DatabaseURL is DATABASE_URL: postgres://... or sqlite:<file>. When unset,
	// a SQLite file in the user's data folder (see paths.DataDir).
	DatabaseURL string
	Port        int // PORT, default 8080
	// ListenHost is the interface the backend listens on (LISTEN_HOST, default
	// 127.0.0.1, so only this machine can connect; 0.0.0.0 opens it to the network).
	ListenHost string
	// SteamAPIKey is STEAM_API_KEY. When unset, the key the setup page saved
	// in the OS keychain (or SettingsFile without one) is used, and without
	// one the app asks for it on a setup page.
	SteamAPIKey string
	// SettingsFile is settings.json in the user's data folder. It holds the
	// Steam API key only where there is no OS keychain.
	SettingsFile string
	// PublicURL is the address browsers use for the app (PUBLIC_URL, default
	// http://localhost:8080). Steam sends users back here after sign-in.
	PublicURL string
	// LogDir, when set (LOG_DIR), also receives every log line, in one file
	// per day: <LogDir>/YYYY-MM-DD.log. Unset logs to the console only;
	// `make dev LOG=1` sets it to backend/logs.
	LogDir string
	// Features turns on unfinished features (FEATURES, a comma-separated
	// list such as "game-stats"). Released builds leave it empty.
	Features Features
}

// Features is the set of unfinished features switched on.
type Features map[string]bool

// GameStats is the Game stats page (hours played by year, range or all time).
const GameStats = "game-stats"

// List returns the switched-on features, sorted.
func (f Features) List() []string {
	out := []string{}
	for name, on := range f {
		if on {
			out = append(out, name)
		}
	}
	slices.Sort(out)
	return out
}

func parseFeatures(s string) Features {
	f := Features{}
	for _, name := range strings.Split(s, ",") {
		if name = strings.ToLower(strings.TrimSpace(name)); name != "" {
			f[name] = true
		}
	}
	return f
}

func Load() (Config, error) {
	cfg := Config{
		DatabaseURL: os.Getenv("DATABASE_URL"),
		Port:        8080,
		ListenHost:  os.Getenv("LISTEN_HOST"),
		SteamAPIKey: os.Getenv("STEAM_API_KEY"),
		PublicURL:   strings.TrimRight(os.Getenv("PUBLIC_URL"), "/"),
		LogDir:      os.Getenv("LOG_DIR"),
		Features:    parseFeatures(os.Getenv("FEATURES")),
	}
	if cfg.ListenHost == "" {
		cfg.ListenHost = "127.0.0.1"
	}
	if cfg.DatabaseURL == "" {
		db, err := paths.DefaultDatabase()
		if err != nil {
			return cfg, err
		}
		cfg.DatabaseURL = "sqlite:" + db
	}
	settingsFile, err := paths.SettingsFile()
	if err != nil {
		return cfg, err
	}
	cfg.SettingsFile = settingsFile
	if p := os.Getenv("PORT"); p != "" {
		n, err := strconv.Atoi(p)
		if err != nil || n < 1 || n > 65535 {
			return cfg, fmt.Errorf("PORT must be a port number, got %q", p)
		}
		cfg.Port = n
	}
	if cfg.PublicURL == "" {
		cfg.PublicURL = fmt.Sprintf("http://localhost:%d", cfg.Port)
	}
	if u, err := url.Parse(cfg.PublicURL); err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || (u.Path != "" && u.Path != "/") {
		return cfg, fmt.Errorf("PUBLIC_URL must look like https://example.com, got %q", cfg.PublicURL)
	}
	return cfg, nil
}
