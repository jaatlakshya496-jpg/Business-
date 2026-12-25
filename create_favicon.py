#!/usr/bin/env python3
import struct
import os

def create_favicon():
    # Create a 32x32 2-color .ico file
    # ICO header
    # Bytes 0-1: Reserved (must be 0)
    # Bytes 2-3: Image type (1 for icon)
    # Bytes 4-5: Number of images
    
    # Directory entry for 32x32 icon
    # Byte 6: Width (0 = 256, 16 = 16, etc.)
    # Byte 7: Height (0 = 256, 32 = 32, etc.)
    # Byte 8: Color count (0 = default, 2 = 2-color)
    # Byte 9: Reserved (must be 0)
    # Bytes 10-11: Color planes (must be 0)
    # Bytes 12-13: Bytes per row
    # Bytes 14-15: Image width
    # Bytes 16-17: Image height
    # Then image data
    
    # Create a 32x32 RGBA icon with navy (top) and cyan (bottom) half
    # Navy: #071B3A, Cyan: #00A6E8
    data = bytearray(32 * 32 * 4)  # 32x32 RGBA = 4096 bytes
    
    for i in range(32):
        for j in range(32):
            idx = (i * 32 + j) * 4
            if i < 16:
                # Navy background
                data[idx + 0] = 7   # R
                data[idx + 1] = 27  # G  
                data[idx + 2] = 58  # B
                data[idx + 3] = 255 # A
            else:
                # Cyan foreground
                data[idx + 0] = 0    # R
                data[idx + 1] = 162  # G (0xA2)
                data[idx + 2] = 238  # B (0xEE)
                data[idx + 3] = 255  # A
    
    # Build the ICO file
    with open('favicon32.ico', 'wb') as f:
        # ICO header
        f.write(b'\x00\x00')  # Reserved
        f.write(b'\x01\x00')  # Image type (1 = icon)
        f.write(b'\x01\x00')  # Number of images
        
        # Directory entry
        f.write(bytes([32, 32, 0, 0, 0, 0, 0]))  # width, height, color count, reserved, planes
        # Bytes per row and dimensions
        f.write(struct.pack('<HHI', 0, 32*32*4, 32*32))
        
        # Image data
        f.write(bytes(data))
    
    print("Created favicon32.ico successfully")

if __name__ == '__main__':
    create_favicon()