---
title: "Xray VLESS + XHTTP + TLS Relay, WARP: Настройка надёжного проксирования через два сервера"
draft: false
meta_desc: "В этом уроке пошагово настраиваем Xray на двух серверах, Caddy reverse proxy, VLESS + XHTTP + TLS, WARP через MASQUE как выходной канал."
date: 2026-05-06T12:00:00
tags:
- криптография
- проксирование
---

Итак, сегодня мы поговорим о том, **как пошагово настроить проксирование вашего трафика через два сервера**. Мы установим Xray, используем Caddy как reverse proxy, задействуем связку VLESS + XHTTP + TLS, а также используем WARP через MASQUE как выходной канал.

Это может быть полезно, если вы беспокоитесь о приватности и хотите спрятать свой реальный IP. Скажу сразу, что любой человек имеет право на разумный уровень приватности, доступ к независимой информации и на тайну личной переписки без каких-либо объяснений. Впрочем, в рамках данной статьи мы просто решаем сферическую инженерную задачу в вакууме ради спортивного интереса. Учтите, что:

- Эта статья носит исключительно информационный и образовательный характер. Это не юридическая, техническая или иная профессиональная консультация.
- Я не могу гарантировать, что представленные инструкции подходят хоть для чего-нибудь. Вы следуете им на свой страх и риск. Если вы не понимаете, что и зачем вы делаете, возможно, лучше этого не делать вовсе. Я не могу гарантировать, что всё это будет работать в вашей среде.
- Я не агитирую вас к чему бы то ни было &mdash; мы просто обсуждаем современные технологии, ничего больше.
- Никогда не используйте эти технологии в злонамеренных целях: не пытайтесь атаковать чужую инфраструктуру, нарушать правила сервисов и вообще быть плохишом. Это средство для разумного уровня приватности, а не магический плащ-невидимка для крутых хакеров. Как говорил О. Бендер, уголовный кодекс нужно чтить.
- Использование данных технологий может быть ограничено или запрещено в некоторых странах, так что самостоятельно изучите законодательство.

<div class="callout">
  <p><b>Видеоурок по данной теме <a href="https://www.youtube.com/watch?v=YdV-09GmezA">доступен на YouTube</a></b>. Также вас может заинтересовать <a href="https://www.youtube.com/watch?v=5_67h-HjwfA&list=PLWlFXymvoaJ9eyhChuHFyRrw0nLQfrey8">весь плейлист по технологиям проксирования</a>, где рассказывается много чего интересного.</p>

  <p>Также можно <a href="https://t.me/dev_in_ruby_colors">подписаться на мой канал в Telegram</a> или <a href="https://t.me/joinchat/MxYT6-01eeA1NTYy">вступить в наш чат для любителей IT</a>.</p>
</div>

## Что нам потребуется

- Два сервера. Можно купить VPS, предложений на рынке выше крыши. Главное, чтобы был публичный IP и доступ с правами root
- Установленная ОС (Linux). Мы будем использовать Ubuntu (24 или 26), но подойдут и другие дистрибутивы, просто команды могут несколько отличаться. Windows здесь не рассматривается. Учтите также, что я не показываю полный процесс настройки сервера с нуля &mdash; мы будем выполнять лишь минимально необходимые действия. Если вы хотите узнать, как настроить вход на сервер по ключам, сделать свой DNS resolver, врубить BBR и прочее, <a href="https://www.youtube.com/watch?v=5_67h-HjwfA&list=PLWlFXymvoaJ9eyhChuHFyRrw0nLQfrey8">то смотрите отдельное видео</a>, где также описана более простая схема проксирования. Вообще, многое из этого видео я действительно советую сделать.
- Купленное доменное имя, которое указывает на публичный IPv4 сервера Б (запись типа `A`). Поддомен тоже подойдёт.
- Установленный терминал.
- Базовое понимание команд Linux или по крайней мере опыт работы в терминале.

## Общая схема настройки

Итак, у нас будет два сервера, которые мы условно назовём <del>буквами "эм" и "жо"</del> "промежуточный" и "внешний":

- **Промежуточный сервер** (сокращённо "сервер А") &mdash; это тот сервер, куда будет подключаться ваш клиент. Он будет проксировать трафик дальше на внешний сервер.
- **Внешний сервер** (сокращённо "сервер Б") будет выпускать трафик непосредственно в интернет через такой сервис, как **WARP**. Ваше купленное доменное имя должно как раз указывать на адрес сервера Б.
С WARP сайт, на который мы заходим, видит выходной IP Cloudflare. В этом примере сервер Б подключается к Cloudflare по MASQUE поверх HTTP/2. Для этого ему нужен исходящий TCP на порт 443. Входящий порт 443 на том же сервере занимает Caddy.

Короче, сервер А принимает трафик клиента, шлёт его на сервер Б, а тот уже выпускает всё это в бескрайние просторы интернета. Не перепутайте, где какая команда запускается!

**Обновление от 31 декабря 2026 года.** В видеоверсии вы можете встретить старую настройку WARP через WireGuard. Ниже я показываю вариант с MASQUE. Примеры рассчитаны на Xray-core v26.12.31. На обоих серверах понадобятся права sudo и Bash.

## Установка и настройка Xray на сервере А

Итак, на севере диком... Точнее, на сервере промежуточном устанавливаем Xray:

```plain
sudo apt update && sudo apt install -y vim curl jq openssl

curl -fsSL https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh -o install-release.sh && sudo bash install-release.sh install --version 26.12.31

xray version
```

Если выдалась версия Xray, то всё хорошо.

Теперь немного понастраиваем всё это дело:

```plain
sudo vim /usr/local/etc/xray/config.json
```

Вам потребуется следующая конфигурация:

```json
{
  "log": {
    "access": "/var/log/xray/access.log",
    "error": "/var/log/xray/error.log",
    "loglevel": "warning",
    "maskAddress": "full",
    "dnsLog": false
  },
  "dns": {
    "servers": [
      "1.1.1.1",
      "8.8.8.8"
    ],
    "queryStrategy": "UseIPv4"
  },
  "inbounds": [
    {
      "tag": "client-xhttp-reality-in",
      "listen": "0.0.0.0",
      "port": 443,
      "protocol": "vless",
      "settings": {
        "clients": [
          {
            "id": "CLIENT_UUID",
            "email": "main-client",
            "flow": "xtls-rprx-vision"
          }
        ],
        "decryption": "CLIENT_TO_A_DECRYPTION"
      },
      "streamSettings": {
        "network": "xhttp",
        "security": "reality",
        "xhttpSettings": {
          "path": "/assets",
          "mode": "stream-one"
        },
        "realitySettings": {
          "show": false,
          "dest": "www.microsoft.com:443",
          "xver": 0,
          "serverNames": [
            "www.microsoft.com"
          ],
          "privateKey": "A_REALITY_PRIVATE_KEY",
          "shortIds": [
            "A_REALITY_SHORT_ID"
          ]
        }
      },
      "sniffing": {
        "enabled": true,
        "destOverride": [
          "http",
          "tls",
          "quic"
        ]
      }
    },
    {
      "tag": "local-test-socks",
      "listen": "127.0.0.1",
      "port": 10808,
      "protocol": "socks",
      "settings": {
        "udp": true
      }
    }
  ],
  "outbounds": [
    {
      "tag": "relay-b",
      "protocol": "vless",
      "settings": {
        "address": "SERVER_B_DOMAIN",
        "port": 443,
        "id": "A_TO_B_UUID",
        "encryption": "A_TO_B_ENCRYPTION",
        "flow": "xtls-rprx-vision"
      },
      "streamSettings": {
        "network": "xhttp",
        "security": "tls",
        "tlsSettings": {
          "serverName": "SERVER_B_DOMAIN",
          "alpn": [
            "h2",
            "http/1.1"
          ],
          "fingerprint": "chrome"
        },
        "xhttpSettings": {
          "path": "/assets",
          "mode": "stream-up"
        },
        "sockopt": {
          "domainStrategy": "UseIPv4"
        }
      }
    }
  ],
  "routing": {
    "rules": [
      {
        "type": "field",
        "inboundTag": [
          "client-xhttp-reality-in",
          "local-test-socks"
        ],
        "outboundTag": "relay-b"
      }
    ]
  }
}
```

Вставьте в этот конфиг **свои** значения, в частности:

- `CLIENT_UUID` генерируется через `xray uuid`, потом это надо будет сообщить клиенту
- `CLIENT_TO_A_DECRYPTION` генерируется через `xray vlessenc`, оттуда берётся блок `decryption`. Учтите, что там будет их два варианта, выбирайте один. Только не потеряйте вывод этой команды, нам ещё потребуется парное значение.
- `A_REALITY_PRIVATE_KEY` создаётся через `xray x25519`, откуда берётся private key, опять же не потеряйте вывод команды.
- `A_REALITY_SHORT_ID` создаётся через `openssl rand -hex 8`, это потребуется и для клиента.
- `SERVER_B_DOMAIN` &mdash; доменное имя сервера Б.
- `A_TO_B_UUID` генерируется через `xray uuid`, потом это же значение используем на Б.
- `A_TO_B_ENCRYPTION` генерируется через `xray vlessenc`, отсюда берётся блок `encryption` (потому что `decryption` пойдёт на сервер Б).

Заметьте, что в конфиге также добавлен `"tag": "local-test-socks"`. Это временная штука, которую мы используем для тестирования канала между А и Б. После теста её можно убрать.

<div class="callout">
<p>Трафик между клиентом и сервером можно дополнительно защитить с помощью Finalmask. <a href="https://www.youtube.com/watch?v=P85lXHhoNxI&list=PLWlFXymvoaJ9eyhChuHFyRrw0nLQfrey8&index=7">Про это у меня есть отдельный урок</a>.</p>
</div>

Теперь всё проверяем и запускаем:

```plain
sudo /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json

sudo systemctl enable --now xray

sudo systemctl restart xray

sudo systemctl status xray
```

Если никаких ошибок нет, двигаемся дальше.

## Установка Xray и Caddy на сервере Б

Теперь переходим на внешний сервер Б и устанавливаем Xray:

```plain
sudo apt update
sudo apt install -y vim curl jq debian-keyring debian-archive-keyring apt-transport-https ca-certificates gnupg

curl -fsSL https://raw.githubusercontent.com/XTLS/Xray-install/main/install-release.sh -o install-release.sh && sudo bash install-release.sh install --version 26.12.31
```

Теперь ставим там Caddy (если хотите, можно и nginx, только сертификаты правильно выпустите):

```plain
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' \
  | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' \
  | sudo tee /etc/apt/sources.list.d/caddy-stable.list

sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg
sudo chmod o+r /etc/apt/sources.list.d/caddy-stable.list

sudo apt update
sudo apt install -y caddy
```

## Регистрируем устройство в Cloudflare WARP на сервере Б

Чтобы Xray смог подключиться к WARP, нам понадобятся ключи и адреса. Получим их с помощью [usque](https://github.com/Diniboy1123/usque), стороннего клиента WARP. Он нужен ровно на этапе регистрации. Поднимать ещё один прокси, добавлять usque в автозагрузку и менять маршруты на VPS не придётся.

Если у вас уже есть рабочий `config.json` от usque, пропустите регистрацию. В команде сборки ниже укажите путь к существующему файлу. На своём сервере я сравнил оба ключа и оба IPv4-адреса из usque с действующим конфигом Xray. Совпали все четыре значения.

Для новой установки возьмём [usque v5.0.0](https://github.com/Diniboy1123/usque/releases/tag/v5.0.0). На сервере Б под обычным пользователем с sudo выполним:

```bash
sudo apt install -y unzip jq curl
(
  set -eu
  umask 077
  mkdir -p "$HOME/usque-masque"
  cd "$HOME/usque-masque"
  if [ -e config.json ]; then
    echo "config.json уже существует, регистрацию пропускаем"
    exit 0
  fi
  case "$(uname -m)" in
    x86_64)
      arch=amd64
      sha=5a59df1db181e4bb3b8f362534c033d5a547477656c231b6bea906b01ce7be72
      ;;
    aarch64)
      arch=arm64
      sha=8139041c0eaf372c2dd5408c3be0bfee56b736d50aba4d03ef1856b135783531
      ;;
    *) echo "Для этой архитектуры выберите архив вручную" >&2; exit 1 ;;
  esac
  curl -fLsS "https://github.com/Diniboy1123/usque/releases/download/v5.0.0/usque_5.0.0_linux_${arch}.zip" -o usque.zip
  printf '%s  usque.zip\n' "$sha" | sha256sum -c -
  unzip -p usque.zip usque > usque
  chmod 700 usque
  ./usque register
  chmod 600 config.json
)
```

При регистрации прочитайте условия Cloudflare и следуйте подсказкам. Если команда завершилась с ошибкой, сначала разберитесь с ней. Результат регистрации лежит в `~/usque-masque/config.json`. В нём есть приватный ключ и токен доступа, так что целиком этот файл в чат не кидайте.

Посмотрим, что получилось, не выводя секреты:

```bash
jq '{endpoint_h2_v4, ipv4, fields: keys}' "$HOME/usque-masque/config.json"
```

Тут легко перепутать два адреса. По `endpoint_h2_v4` Xray подключается к Cloudflare, а `ipv4` получает наше устройство внутри туннеля. У меня это `162.159.198.2` и `172.16.0.2` соответственно. Если поле для HTTP/2 пустое, usque использует `162.159.198.2`. Ниже мы сделаем так же.

## Настройка Xray на сервере Б

Теперь создадим шаблон. Файл регистрации usque оставляем в покое.

```bash
umask 077
vim "$HOME/xray-b.template.json"
```

Вставьте следующий JSON. Руками замените только `A_TO_B_UUID` и `A_TO_B_DECRYPTION`. Первый уже указан в `relay-b` на А, второй берём из той же пары `xray vlessenc`, из которой взяли `A_TO_B_ENCRYPTION`. Все четыре значения с префиксом `WARP_` пока оставьте как есть.

```json
{
  "log": {
    "access": "/var/log/xray/access.log",
    "error": "/var/log/xray/error.log",
    "loglevel": "warning",
    "maskAddress": "full",
    "dnsLog": false
  },
  "dns": {
    "servers": [
      "1.1.1.1",
      "8.8.8.8"
    ],
    "queryStrategy": "UseIPv4"
  },
  "inbounds": [
    {
      "tag": "vless-xhttp-from-a",
      "listen": "127.0.0.1",
      "port": 10085,
      "protocol": "vless",
      "settings": {
        "clients": [
          {
            "id": "A_TO_B_UUID",
            "email": "server-a",
            "flow": "xtls-rprx-vision"
          }
        ],
        "decryption": "A_TO_B_DECRYPTION"
      },
      "streamSettings": {
        "network": "xhttp",
        "security": "none",
        "xhttpSettings": {
          "path": "/assets",
          "mode": "stream-up"
        }
      },
      "sniffing": {
        "enabled": true,
        "destOverride": [
          "http",
          "tls",
          "quic"
        ]
      }
    }
  ],
  "outbounds": [
    {
      "tag": "warp-masque",
      "protocol": "masque",
      "targetStrategy": "ForceIPv4",
      "settings": {
        "address": "WARP_ENDPOINT",
        "port": 443
      },
      "streamSettings": {
        "method": "masque",
        "security": "tls",
        "tlsSettings": {
          "serverName": "consumer-masque.cloudflareclient.com",
          "alpn": [
            "h2"
          ]
        },
        "masqueSettings": {
          "warp": {
            "privateKey": "WARP_PRIVATE_KEY",
            "publicKey": "WARP_PUBLIC_KEY",
            "address": [
              "WARP_ADDRESS/32"
            ]
          }
        }
      }
    }
  ],
  "routing": {
    "rules": [
      {
        "type": "field",
        "inboundTag": [
          "vless-xhttp-from-a"
        ],
        "outboundTag": "warp-masque"
      }
    ]
  }
}
```

За разрешение доменных имён отвечает `targetStrategy: ForceIPv4` на уровне исходящего подключения. Xray запрашивает IPv4 через свой DNS до отправки трафика в MASQUE. В этом примере DNS-запросы к `1.1.1.1` и `8.8.8.8` уходят с сервера Б вне WARP. У меня на Б работает Unbound, поэтому я использую `"servers": ["tcp+local://127.0.0.1:53"]`. Подставляйте этот вариант, только если у вас там действительно слушает DNS-резолвер с поддержкой TCP.

Теперь соберём конфиг. В `private_key` уже лежит нужная строка. А вот `endpoint_pub_key` — это публичный ключ сервера Cloudflare в формате PEM. От него нам нужна только начинка, без заголовка, подвала и переносов строк. Заодно добавим к внутреннему адресу маску `/32`.

```bash
(
  set -eu
  umask 077
  reg="$HOME/usque-masque/config.json"
  tmp=$(mktemp --suffix=.json)
  trap 'rm -f "$tmp"' EXIT
  sudo jq -e --slurpfile reg "$reg" '
    def required: if type == "string" and length > 0 then . else error("Пустое поле usque") end;
    $reg[0] as $u |
    .outbounds[0] |= (
      .settings.address = ($u.endpoint_h2_v4 | if . == null or . == "" then "162.159.198.2" else . end) |
      .streamSettings.masqueSettings.warp = {
        privateKey: ($u.private_key | required),
        publicKey: ($u.endpoint_pub_key | required |
          gsub("-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\\s"; "") | required),
        address: [($u.ipv4 | required) + "/32"]
      }
    )
  ' "$HOME/xray-b.template.json" > "$tmp"
  sudo /usr/local/bin/xray run -test -config "$tmp"
  dest=/usr/local/etc/xray/config.json
  if sudo test -f "$dest"; then
    backup=$(sudo mktemp /root/xray-before-masque.XXXXXXXX)
    sudo cp "$dest" "$backup"
    echo "Копия прежнего конфига: $backup"
  fi
  owner=$(systemctl show xray -p User --value)
  sudo install -o "${owner:-root}" -g root -m 600 "$tmp" "$dest"
)
```

Если проверка прошла успешно, запускаем Xray:

```bash
sudo systemctl enable xray
sudo systemctl restart xray
sudo systemctl status xray --no-pager
```

Заметьте, что в данном случае Xray вообще не торчит наружу, потому что трафик в него будет прилетать от Caddy.

## Настраиваем Caddy на сервере Б

Редактируем конфиг Caddy на сервере Б:

```plain
sudo vim /etc/caddy/Caddyfile
```

Он будет примерно таким:

```plain
SERVER_B_DOMAIN {
    @xhttp path /assets /assets/*
    handle @xhttp {
        reverse_proxy 127.0.0.1:10085 {
            flush_interval -1
            transport http {
                versions h2c 1.1
            }
        }
    }

    handle /healthz {
        header Content-Type application/json
        respond `{"status":"ok","service":"api-gateway"}` 200
    }

    handle {
        encode gzip zstd
        root * /usr/share/caddy/api
        file_server
    }
}
```

Замените `SERVER_B_DOMAIN` на ваш домен, указывающий на сервер Б.

Затем имеет смысл создать страницу-заглушку:

```plain
sudo mkdir -p /usr/share/caddy/api

sudo vim /usr/share/caddy/api/index.html
```

Внутрь этого файла HTML засуньте любую разметку для страницы-заглушки. Это может быть сайт-визитка, какая-нибудь служебная информация или что-то ещё. При желании можно добавить стили, favicon, robots.txt и прочее.

Всё проверяем и запускаем:

```plain
sudo caddy validate --config /etc/caddy/Caddyfile

sudo systemctl enable --now caddy

sudo systemctl restart caddy
```

## Проверка на сервере Б

Запускаем:

```plain
curl -fsS https://SERVER_B_DOMAIN/

sudo ss -lntup | grep -E ':80|:443|:10085'
```

Замените `SERVER_B_DOMAIN` на ваш реальный домен. Вы должны увидеть страницу-заглушку, а также информацию о занятых портах. Caddy должен занять порты 80 и 443, а Xray &mdash; порт 10085. Если у вас используется фаерволл, порты 80 и 443 надо открыть.

## Проверка на сервере А

Теперь проверим канал между А и Б. На сервере А запустим:

```plain
curl -fsS --connect-timeout 8 https://SERVER_B_DOMAIN/
curl -fsS --max-time 30 --noproxy "" -x socks5h://127.0.0.1:10808 https://www.cloudflare.com/cdn-cgi/trace
```

Первая команда проверяет HTTPS и страницу-заглушку на Б. Вторая отправляет запрос через тестовый SOCKS на А, затем через Б и WARP. Ищите строку `warp=on`. Вход через REALITY на А мы пока не проверили. Для этого импортируем ссылку ниже и откроем тот же адрес в браузере через клиент.

## Формируем клиентскую ссылку

Ссылка для клиента будет выглядеть так:

```plain
vless://CLIENT_UUID@A_IP:443?encryption=CLIENT_TO_A_ENCRYPTION&flow=xtls-rprx-vision&security=reality&sni=www.microsoft.com&fp=chrome&pbk=A_REALITY_PUBLIC_KEY&sid=A_REALITY_SHORT_ID&type=xhttp&path=%2Fassets&mode=stream-one#A-B-WARP
```

Сюда вставьте:

- `CLIENT_UUID` &mdash; это идентификатор, который вы генерировали на сервере А для клиента (не для сервера Б!).
- `A_IP` &mdash; адрес сервера А.
- `CLIENT_TO_A_ENCRYPTION` &mdash; поле `encryption`, полученное после запуска команды `xray vlessenc` на сервере А. Соответствующее значение `decryption` вы уже добавили на А.
- `A_REALITY_PUBLIC_KEY` &mdash; открытый ключ (он же `password`), сгенерированный командой `xray x25519` на сервере А. Соответствующий приватный ключ вы уже задали на сервере А.
- `A_REALITY_SHORT_ID` &mdash; значение, полученное командой `openssl rand -hex 8` на сервере А.

Теперь эту клиентскую ссылку можно засунуть в любой современный клиент, например V2RayN (десктоп), V2RayNG (мобильные ОС), Streisand (яблочники), Onexray (кросс-платформенная штука), Happ proxy utility (кросс-платформенная) и множество других.

## Если что-то пошло не так

Итак, если у вас что-то пошло не по плану (а при первой настройке это весьма вероятно), вот небольшой чеклист в помощь:

- **Проверьте, где выполняется команда.** Часть команд запускается на сервере А, часть &mdash; на сервере Б. Это частая причина путаницы.
- **Проверьте DNS.** Домен `SERVER_B_DOMAIN` должен указывать именно на сервер Б, а не на сервер А.
- **Проверьте открытые порты.** На сервере Б должны быть доступны `80` и `443`, а порт `10085` должен слушать только `127.0.0.1`. На сервере А должен быть доступен порт `443`.
- **Проверьте Caddy.** Команда `sudo systemctl status caddy` не должна показывать ошибок, а `curl -I https://SERVER_B_DOMAIN` должен возвращать ответ от сервера.
- **Проверьте Xray.** Запустите `sudo /usr/local/bin/xray run -test -config /usr/local/etc/xray/config.json` на обоих серверах. Если там какие-то ошибки, их нужно обязательно исправить.
- **Не перепутайте UUID.** `CLIENT_UUID` используется только для клиента, а `A_TO_B_UUID` — только для связи сервера А с сервером Б.
- **Не перепутайте encryption/decryption.** Значение `encryption` ставится на стороне клиента/исходящего подключения, а парное `decryption` — на принимающей стороне.
- **Проверьте ключи REALITY.** В клиентской ссылке должен быть публичный ключ, а на сервере А — приватный.
- **Проверьте `shortId`.** Значение в клиентской ссылке должно совпадать с `shortIds` на сервере А.
- **Проверьте `path`.** Сверяйте путь отдельно для каждого участка. Клиент и вход А используют `stream-one`, а выход А и вход Б — `stream-up`. На втором участке путь должен подходить под правило Caddy.
- **Проверьте WARP.** Если через тестовый SOCKS открывается `https://1.1.1.1/cdn-cgi/trace` и видно `warp=on`, а запрос по домену зависает, начните с DNS на Б. Если не работает и запрос по IP, проверьте доступность TCP 443 до `endpoint_h2_v4` и ошибки MASQUE на Б. Ответ от `/healthz` подтверждает только работу Caddy.
- **Проверьте время на серверах.** Сильное расхождение времени может ломать TLS/REALITY.
- **Проверьте версии Xray.** Выполните `xray version` на обоих серверах. В примерах используется плоский формат VLESS outbound без `vnext`. На Б нужна поддержка MASQUE.
- **Смотрите логи.** Полезную информацию можно найти в `/var/log/xray/error.log`, `/var/log/xray/access.log`, а также в выводе `journalctl -u xray -e`.