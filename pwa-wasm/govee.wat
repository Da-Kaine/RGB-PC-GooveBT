(module
  ;; Single memory instance: 1 page = 64KB
  (memory (export "memory") 1)

  ;; Calculate XOR checksum of `len` bytes at `ptr`
  (func $calculate_checksum (export "calculate_checksum") (param $ptr i32) (param $len i32) (result i32)
    (local $i i32)
    (local $checksum i32)
    (local.set $checksum (i32.const 0))
    (local.set $i (i32.const 0))
    (block $break
      (loop $top
        (br_if $break (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $checksum
          (i32.xor
            (local.get $checksum)
            (i32.load8_u (i32.add (local.get $ptr) (local.get $i)))
          )
        )
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $top)
      )
    )
    (local.get $checksum)
  )

  ;; Zero-fill a buffer of `len` bytes at `ptr`
  (func $clear_buffer (param $ptr i32) (param $len i32)
    (local $i i32)
    (local.set $i (i32.const 0))
    (block $break
      (loop $top
        (br_if $break (i32.ge_u (local.get $i) (local.get $len)))
        (i32.store8 (i32.add (local.get $ptr) (local.get $i)) (i32.const 0))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $top)
      )
    )
  )

  ;; Build Power Command (20 bytes): 0x33 0x01 (state) 00... [checksum]
  (func $build_power_cmd (export "build_power_cmd") (param $out_ptr i32) (param $state i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0x33))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x01))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 2)) (local.get $state))
    ;; Calculate checksum over first 19 bytes
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Build KeepAlive Command (20 bytes): 0xaa 0x01 00... 0xab
  (func $build_keepalive_cmd (export "build_keepalive_cmd") (param $out_ptr i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0xaa))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x01))
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Build Brightness Command (20 bytes): 0x33 0x04 (level 0-100) 00... [checksum]
  (func $build_brightness_cmd (export "build_brightness_cmd") (param $out_ptr i32) (param $level i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0x33))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x04))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 2)) (local.get $level))
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Build Solid Color Command (20 bytes): 0x33 0x05 0x15 0x01 R G B 0... 0xff 0x7f 0... [checksum]
  (func $build_color_cmd (export "build_color_cmd") (param $out_ptr i32) (param $r i32) (param $g i32) (param $b i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0x33))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x05))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 2)) (i32.const 0x15))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 3)) (i32.const 0x01))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 4)) (local.get $r))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 5)) (local.get $g))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 6)) (local.get $b))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 14)) (i32.const 0xff))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 15)) (i32.const 0x7f))
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Build Segment Color Command (20 bytes): 0x33 0x05 0x15 0x01 R G B 0... 0... seg_lo seg_hi ... [checksum]
  (func $build_segment_cmd (export "build_segment_cmd") (param $out_ptr i32) (param $seg_lo i32) (param $seg_hi i32) (param $r i32) (param $g i32) (param $b i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0x33))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x05))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 2)) (i32.const 0x15))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 3)) (i32.const 0x01))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 4)) (local.get $r))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 5)) (local.get $g))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 6)) (local.get $b))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 12)) (local.get $seg_lo))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 13)) (local.get $seg_hi))
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Build Mode Command (Music / Scene)
  ;; category: 0x04 (scene) or 0x13 (music)
  ;; mode_id: specific mode byte
  (func $build_mode_cmd (export "build_mode_cmd") (param $out_ptr i32) (param $category i32) (param $mode_id i32) (result i32)
    (call $clear_buffer (local.get $out_ptr) (i32.const 20))
    (i32.store8 (local.get $out_ptr) (i32.const 0x33))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 1)) (i32.const 0x05))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 2)) (local.get $category))
    (i32.store8 (i32.add (local.get $out_ptr) (i32.const 3)) (local.get $mode_id))
    ;; For music mode, byte 4 is usually 0x63
    (if (i32.eq (local.get $category) (i32.const 0x13))
      (then
        (i32.store8 (i32.add (local.get $out_ptr) (i32.const 4)) (i32.const 0x63))
      )
    )
    (i32.store8
      (i32.add (local.get $out_ptr) (i32.const 19))
      (call $calculate_checksum (local.get $out_ptr) (i32.const 19))
    )
    (i32.const 20)
  )

  ;; Calculate average RGB from pixel buffer
  ;; `pixel_ptr`: offset in linear memory where RGBA pixels are stored
  ;; `num_pixels`: total number of pixels to average
  ;; `out_rgb_ptr`: 3 bytes buffer for resulting [R, G, B]
  (func $calculate_average_rgb (export "calculate_average_rgb") (param $pixel_ptr i32) (param $num_pixels i32) (param $out_rgb_ptr i32)
    (local $i i32)
    (local $curr_ptr i32)
    (local $r_sum i64)
    (local $g_sum i64)
    (local $b_sum i64)

    (local.set $r_sum (i64.const 0))
    (local.set $g_sum (i64.const 0))
    (local.set $b_sum (i64.const 0))
    (local.set $i (i32.const 0))

    (if (i32.le_s (local.get $num_pixels) (i32.const 0))
      (then
        (i32.store8 (local.get $out_rgb_ptr) (i32.const 0))
        (i32.store8 (i32.add (local.get $out_rgb_ptr) (i32.const 1)) (i32.const 0))
        (i32.store8 (i32.add (local.get $out_rgb_ptr) (i32.const 2)) (i32.const 0))
        (return)
      )
    )

    (block $break
      (loop $top
        (br_if $break (i32.ge_u (local.get $i) (local.get $num_pixels)))
        ;; curr_ptr = pixel_ptr + i * 4
        (local.set $curr_ptr (i32.add (local.get $pixel_ptr) (i32.mul (local.get $i) (i32.const 4))))

        ;; Add R, G, B
        (local.set $r_sum (i64.add (local.get $r_sum) (i64.extend_i32_u (i32.load8_u (local.get $curr_ptr)))))
        (local.set $g_sum (i64.add (local.get $g_sum) (i64.extend_i32_u (i32.load8_u (i32.add (local.get $curr_ptr) (i32.const 1))))))
        (local.set $b_sum (i64.add (local.get $b_sum) (i64.extend_i32_u (i32.load8_u (i32.add (local.get $curr_ptr) (i32.const 2))))))

        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $top)
      )
    )

    ;; Store average R, G, B
    (i32.store8 (local.get $out_rgb_ptr)
      (i32.wrap_i64 (i64.div_u (local.get $r_sum) (i64.extend_i32_u (local.get $num_pixels)))))
    (i32.store8 (i32.add (local.get $out_rgb_ptr) (i32.const 1))
      (i32.wrap_i64 (i64.div_u (local.get $g_sum) (i64.extend_i32_u (local.get $num_pixels)))))
    (i32.store8 (i32.add (local.get $out_rgb_ptr) (i32.const 2))
      (i32.wrap_i64 (i64.div_u (local.get $b_sum) (i64.extend_i32_u (local.get $num_pixels)))))
  )
)
